import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { dump, load } from 'js-yaml';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadObject, clearObjectCache } from '../../src/objects/object-loader.js';
import { loadTrait } from '../../src/objects/trait-loader.js';
import type { ObjectDefinition } from '../../src/objects/types.js';
import { handle as compose } from '../../src/tools/design.compose.js';
import { handle as generate } from '../../src/tools/code.generate.js';
import { runGeneratedApplication, runGeneratedStore } from '../product-reality/render-generated.js';

const NOW = '2026-11-28T12:00:00.000Z';
const billingBindings = {
  amount: 'price', currency: 'price_currency', billing_interval: 'cadence',
  current_period_start: 'period_start', current_period_end: 'period_end', next_payment_due_at: 'next_collection',
};
const grantBindings = { granted_to_id: 'holder_id', granted_for_id: 'party_id', granted_for_name: 'party_name' };

function renameFields(object: string, trait: string, bindings: Record<string, string>): ObjectDefinition {
  let yaml = dump(loadObject(object));
  for (const [old, field] of Object.entries(bindings)) yaml = yaml.replaceAll(new RegExp(`\\b${old}\\b`, 'g'), field);
  const definition = load(yaml) as ObjectDefinition;
  definition.traits.find(ref => ref.name === trait)!.fieldBindings = bindings;
  for (const [old, field] of Object.entries(bindings)) definition.schema[field] ??= loadTrait(trait).schema[old]!;
  return definition;
}

let folder: string;
const previous = process.env.OODS_OBJECTS_DIR;
beforeAll(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'oods-s256-bindings-'));
  const subscription = renameFields('Subscription', 'financial/Billable', billingBindings);
  // A payment history line keeps its own amount, independent of the field that holds the subscription's price.
  for (const sample of subscription.samples ?? []) {
    const history = sample.payment_history as Array<Record<string, unknown>> | undefined;
    for (const payment of history ?? []) {
      payment.amount = payment.price;
      delete payment.price;
    }
  }
  const contract = load(`
object: { name: Contract, version: 1.0.0, domain: test, description: A service contract with its own terms. }
traits:
  - name: lifecycle/Stateful
    parameters: { states: [draft, active, ended], initialState: draft }
schema:
  contract_id: { type: string, required: true, description: Its id. }
  name: { type: string, required: true, description: Its name. }
  amount: { type: integer, required: true, description: Fee in cents. }
  currency: { type: string, required: true, description: ISO currency. }
  billing_interval: { type: string, required: true, description: How often it is invoiced. }
  current_period_start: { type: datetime, required: false, description: When the service term began. }
  current_period_end: { type: datetime, required: false, description: When the service term ends. }
  payment_status: { type: string, required: false, description: Its collections state. }
samples:
  - { contract_id: c1, name: Cleaning, amount: 50000, currency: EUR, billing_interval: yearly, current_period_start: '2026-01-01T00:00:00Z', current_period_end: '2027-01-01T00:00:00Z', payment_status: paid, status: active }
`);
  const grant = renameFields('Grant', 'core/Mandate', grantBindings);
  grant.schema.scope = { ...loadTrait('core/Mandate').schema.scope!, readOnly: false };
  const unnamedGrant = structuredClone(grant);
  unnamedGrant.object.name = 'UnnamedGrant';
  const mandate = unnamedGrant.traits.find(ref => ref.name === 'core/Mandate')!;
  mandate.fieldBindings = { granted_to_id: null, granted_for_id: null, granted_for_name: null };
  for (const field of Object.values(grantBindings)) {
    delete unnamedGrant.schema[field];
    for (const sample of unnamedGrant.samples ?? []) delete sample[field];
  }
  // Keep the production fixture's record relationships for Grant; the team fixture with missing seats has no such lists.
  delete unnamedGrant.metadata.relatedLists;
  for (const [name, definition] of Object.entries({ Subscription: subscription, Contract: contract, Grant: grant, UnnamedGrant: unnamedGrant })) {
    fs.writeFileSync(path.join(folder, `${name}.object.yaml`), dump(definition));
  }
  process.env.OODS_OBJECTS_DIR = folder;
  clearObjectCache();
});
afterAll(() => {
  if (previous === undefined) delete process.env.OODS_OBJECTS_DIR;
  else process.env.OODS_OBJECTS_DIR = previous;
  clearObjectCache();
  fs.rmSync(folder, { recursive: true, force: true });
});

async function files(object: string) {
  const composed = await compose({ object, context: 'workflow', options: { transient: true } });
  expect(composed.status, JSON.stringify(composed.errors)).toBe('ok');
  const generated = await generate({ schema: composed.schema, framework: 'react', profile: 'build', options: { typescript: true } });
  expect(generated.status, JSON.stringify(generated.errors)).toBe('ok');
  return generated.artifact!.files;
}

describe('record rules read the trait bindings', () => {
  it('a price edit on an active Billable starts a new period in the fields its team bound', async () => {
    const out = runGeneratedStore(await files('Subscription'), `
const s = store.createStore({ now: () => ${JSON.stringify(NOW)} });
const before = s.get('sub_lindqvist_starter');
const after = s.update({ ...before, price: before.price + 100 });
process.stdout.write(JSON.stringify({ before, after }));`) as { before: Record<string, unknown>; after: Record<string, unknown> };
    expect(out.before.period_start).not.toBe(NOW);
    expect(out.after).toMatchObject({ period_start: NOW, next_collection: NOW, payment_status: 'pending' });
    expect(out.after.period_end).not.toBe(out.before.period_end);
    expect(out.after).not.toHaveProperty('current_period_start');
  });

  it('a price edit preserves a service contract’s dates and collections state when it does not compose Billable', async () => {
    const out = runGeneratedStore(await files('Contract'), `
const s = store.createStore({ now: () => ${JSON.stringify(NOW)} });
const before = s.get('c1');
const after = s.update({ ...before, amount: before.amount + 100 });
process.stdout.write(JSON.stringify({ before, after }));`) as { after: Record<string, unknown> };
    expect(out.after).toMatchObject({ amount: 50100, current_period_start: '2026-01-01T00:00:00Z', current_period_end: '2027-01-01T00:00:00Z', payment_status: 'paid' });
  });

  it('Revoke lists only grants with the same recorded holder and party, and Resume names the bound party', async () => {
    const app = await files('Grant');
    const rows = runGeneratedStore(app, `
const s = store.createStore();
const records = s.list({ pageSize: 100 }).records;
const grant = records.find(r => r.name === 'Resend returned transfers');
const left = s.preview(grant[store.idField], 'revoke').leftRunning;
const withoutHolder = { ...grant, holder_id: '' };
const noHolder = store.createStore({ seed: records.map(r => r === grant ? withoutHolder : r) });
process.stdout.write(JSON.stringify([left, noHolder.preview(grant[store.idField], 'revoke').leftRunning]));`);
    expect(rows).toEqual([[{ title: 'Tidewater invoices and payments', state: 'Active' }], []]);
    const rule = runGeneratedApplication(app, `
const workflow = app.createWorkflow({ latency: 0 });
await workflow.navigate('detail', ${JSON.stringify(loadObject('Grant').samples!.find(record => record.status === 'paused')!.grant_id)});
process.stdout.write(JSON.stringify(workflow.actionRule()));`);
    expect(rule).toContain('grants for Blue Harbor Studio should resume');
  });

  it('keeps a form fact even when the team leaves its underlying field writable', async () => {
    const out = runGeneratedStore(await files('Grant'), `
const s = store.createStore();
const grant = s.list({ pageSize: 100 }).records.find(row => Boolean(row.scope));
try { s.update({ ...grant, scope: ['Different work'] }); }
catch (error) { process.stdout.write(JSON.stringify(error.message)); }`);
    expect(out).toBe('This grant\'s “Covers” is kept as your product wrote it, and this app does not change it.');
  });

  it('Revoke has no still-held comparison where the product keeps neither seat', async () => {
    const app = await files('UnnamedGrant');
    const result = runGeneratedStore(app, `
const s = store.createStore();
const grant = s.list({ pageSize: 100 }).records.find(r => r.name === 'Resend returned transfers');
process.stdout.write(JSON.stringify(s.preview(grant[store.idField], 'revoke').leftRunning));`);
    expect(result).toEqual([]);
  });
});
