import { beforeAll, describe, expect, it } from 'vitest';
import { historyAttribution } from '@oods/component-contracts';
import { handle as compose } from '../../src/tools/design.compose.js';
import { handle as generate } from '../../src/tools/code.generate.js';
import type { GeneratedArtifact } from '../../src/codegen/types.js';
import type { UiSchema } from '../../src/schemas/generated.js';
import { runGeneratedStore } from '../product-reality/render-generated.js';

const OBJECTS = ['Approval', 'Grant', 'Task', 'Article', 'Transaction', 'Subscription'] as const;
const fieldsEdited = { Approval: 'status', Grant: 'name', Task: 'name', Article: 'title', Transaction: 'description' } as const;
const PARTY = { id: 'tidewater', name: 'Tidewater Co-op' };
const GRANT = { id: 'tidewater-billing', name: 'Tidewater invoices and payments' };
const ACTOR = { id: 'billing', name: 'Billing Agent', kind: 'agent', for: PARTY, grant: GRANT };
const apps = new Map<string, { schema: UiSchema; files: GeneratedArtifact['files'] }>();

beforeAll(async () => {
  for (const object of OBJECTS) {
    const composed = await compose({ object, context: 'workflow', options: { transient: true } });
    expect(composed.status, object).toBe('ok');
    const generated = await generate({ schema: composed.schema, framework: 'react', profile: 'build' });
    expect(generated.status, object + ' ' + JSON.stringify(generated.errors)).toBe('ok');
    apps.set(object, { schema: composed.schema, files: generated.artifact!.files });
  }
}, 90_000);

describe('generated stores preserve facts', () => {
  it.each(OBJECTS.slice(0, 5))('%s refuses changes to every protected field and can save an editable one', object => {
    const { schema, files } = apps.get(object)!;
    const readOnly = Object.keys(schema.objectSchema!).filter(name => schema.objectSchema![name]!.readOnly);
    expect(readOnly.length).toBeGreaterThan(0);
    const edited = fieldsEdited[object as keyof typeof fieldsEdited];
    const out = runGeneratedStore(files, `
const fresh = () => store.createStore();
const first = fresh().list({ pageSize: 100 }).records[0];
const id = first[store.idField];
const failures = {};
for (const field of ${JSON.stringify(readOnly)}) {
  const s = fresh();
  try { s.update({ ...first, [field]: first[field] === null ? 'changed' : null }); }
  catch (error) { failures[field] = { message: error.message, unchanged: JSON.stringify(s.get(id)) === JSON.stringify(first) }; }
}
const s = fresh();
const previous = s.list({ pageSize: 100 }).records.find(record => '${object}' !== 'Approval' || store.stateOrder[record.status]?.length);
const value = '${object}' === 'Approval' ? store.stateOrder[previous.status][0] : 'Edited by a person';
const updated = s.update({ ...previous, ${edited}: value });
process.stdout.write(JSON.stringify({ failures, updated: updated.${edited}, value, save: 'save' in s }));`) as {
      failures: Record<string, { message: string; unchanged: boolean }>;
      updated: unknown; value: unknown; save: boolean;
    };
    expect(Object.keys(out.failures)).toEqual(readOnly);
    for (const { unchanged, message } of Object.values(out.failures)) {
      expect(unchanged).toBe(true);
      expect(message).toMatch(/kept as your product wrote|Cannot save a missing record/);
    }
    expect(out.updated).toBe(out.value);
    expect(out.save).toBe(false);
  });

  it('names both fields in one refusal and protects a field that was omitted', () => {
    const out = runGeneratedStore(apps.get('Grant')!.files, `
const s = store.createStore();
const first = s.list({ pageSize: 100 }).records.find(record => Boolean(record.scope));
const { scope, ...omitted } = first;
const attempt = (draft) => { try { s.update(draft); } catch (error) { return error.message; } };
const both = attempt({ ...first, scope: [], never_allowed: 'A broader rule' });
const removal = attempt(omitted);
process.stdout.write(JSON.stringify({ both, removal }));`) as { both: string; removal: string };
    expect(out.both).toBe('This grant\'s “Covers” and “Never allowed” are kept as your product wrote them, and this app does not change them.');
    expect(out.removal).toBe('This grant\'s “Covers” is kept as your product wrote it, and this app does not change it.');
  });

  it('signs edits, cancellation and transitions with the supplied party and grant', () => {
    const common = `const s = store.createStore({ actor: ${JSON.stringify(ACTOR)} });`;
    const subscription = runGeneratedStore(apps.get('Subscription')!.files, `${common}
const first = s.list({ status: 'active' }).records[0];
const updated = s.update({ ...first, plan_name: 'Changed plan name' });
const canceled = s.cancel(first[store.idField], 'Budget change', 'budget', false);
process.stdout.write(JSON.stringify([updated.state_history.at(-1), canceled.state_history.at(-1)]));`) as unknown[];
    const grant = runGeneratedStore(apps.get('Grant')!.files, `${common}
const first = s.list({ status: 'active' }).records[0];
const updated = s.transition(first[store.idField], 'pause');
process.stdout.write(JSON.stringify(updated.state_history.at(-1)));`);
    for (const line of [...subscription, grant]) {
      expect(line).toMatchObject({ actor_id: ACTOR.id, actor_kind: ACTOR.kind, on_behalf_of_id: PARTY.id, on_behalf_of_name: PARTY.name, grant_id: GRANT.id, grant_name: GRANT.name });
      expect(historyAttribution(line)?.text).toBe('Billing Agent for Tidewater Co-op · grant: Tidewater invoices and payments');
    }
  });
});
