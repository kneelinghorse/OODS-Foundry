import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import { dump } from 'js-yaml';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { loadObject } from '../../src/objects/object-loader.js';
import { handle as importObjects, readHandle } from '../../src/tools/object.import.js';
import { reloadDefinitions } from '../../src/tools/object.register.js';

let directory: string;
beforeEach(() => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'oods-s256-reimport-'));
  for (const [name, folder] of Object.entries({ OODS_FOUNDRY_HOME: 'home', OODS_OBJECTS_DIR: 'objects', OODS_TRAITS_DIR: 'traits', MCP_SCHEMA_STORE_ROOT: 'store' })) {
    vi.stubEnv(name, path.join(directory, folder));
  }
  reloadDefinitions();
});
afterEach(() => {
  vi.unstubAllEnvs();
  reloadDefinitions();
  fs.rmSync(directory, { recursive: true, force: true });
});
const SQL = `CREATE TABLE accounts (id integer PRIMARY KEY, name text NOT NULL, status text CHECK (status IN ('trial', 'active', 'closed')), balance integer, currency text, created_at timestamptz DEFAULT now());
CREATE TABLE charges (id integer PRIMARY KEY, account_id integer REFERENCES accounts(id), label text NOT NULL);`;
const edits = ['/metadata/listColumns', '/schema/name/description', '/semantics/name/ui_hints'];
const currencies = { balance: { field: 'currency', minorUnits: 100 } };
async function draft(content = SQL) {
  const result = await importObjects({ action: 'draft', source: { format: 'sql', content } });
  if (result.action !== 'draft') throw new Error('Expected a draft');
  return result;
}
async function show(importId: string, object = 'Accounts') {
  const result = await readHandle({ action: 'show', importId, object });
  if (result.action !== 'show') throw new Error('Expected show');
  return result;
}
function validates(reply: unknown) {
  for (const name of ['object.import', 'object.import.read']) {
    const schema = JSON.parse(fs.readFileSync(new URL(`../../src/schemas/${name}.output.json`, import.meta.url), 'utf8'));
    const validate = new Ajv2020({ strict: false }).compile(schema);
    expect(validate(reply), JSON.stringify(validate.errors)).toBe(true);
  }
}

it('compares the accepted rebuild, reports hand edits, and keeps exactly what the team accepts again', async () => {
  const first = await draft();
  const proposal = await show(first.importId);
  const accepted = [...proposal.proposals.filter(p => p.valid).map(p => p.id), ...proposal.lists.filter(p => p.valid).map(p => p.id)];
  const initial = await importObjects({ action: 'apply', importId: first.importId, objects: [
    { name: 'Accounts', proposals: accepted, currencies }, { name: 'Charges' },
  ] });
  validates(initial);
  expect(initial).toMatchObject({ applied: expect.arrayContaining([{ name: 'Accounts', contexts: ['list', 'detail', 'form', 'timeline', 'workflow'] }]) });

  const identical = await draft();
  expect(identical.importId).toBe(first.importId);
  expect(identical.diff.dropsOnOverwrite).toEqual(['Accounts']);
  validates(identical);
  const kept = await show(identical.importId);
  expect(kept.diff).toMatchObject({ status: 'unchanged', traits: { kept: ['Timestampable', 'Stateful'], gone: [] },
    lists: { kept: ['charges'] }, keep: { proposals: accepted, currencies }, edits: [], overwrite: expect.stringContaining('keep') });

  const definition = structuredClone(loadObject('Accounts'));
  definition.metadata.listColumns = [{ field: 'name' }, { field: 'status' }];
  definition.schema.name!.description = 'The name the customer signs with.';
  definition.semantics.name!.ui_hints = { ...definition.semantics.name!.ui_hints, label: 'Account name' };
  const file = path.join(process.env.OODS_OBJECTS_DIR!, 'Accounts.object.yaml');
  const edited = dump(definition, { noRefs: true, sortKeys: true, lineWidth: 120 });
  fs.writeFileSync(file, edited);
  reloadDefinitions();
  const changed = await show(identical.importId);
  expect(changed.diff).toMatchObject({ status: 'changed', edits });
  const keptReply = await importObjects({ action: 'apply', importId: identical.importId, overwrite: true,
    objects: [{ name: 'Accounts', ...changed.diff.keep }] });
  if (keptReply.action !== 'apply') throw new Error('Expected apply');
  validates(keptReply);
  expect(keptReply.applied[0]?.replaced).toMatchObject({ traits: [], lists: [], currencies: [], edits });
  const previous = keptReply.applied[0]!.replaced!.previous!;
  expect(previous).toMatch(/\/replaced\/Accounts-[0-9a-f]{12}\.object\.yaml$/);
  expect(fs.readFileSync(previous, 'utf8')).toBe(edited);
  expect(fs.statSync(previous).mode & 0o777).toBe(0o600);
  expect(loadObject('Accounts').traits.map(trait => trait.name)).toEqual(['Timestampable', 'Stateful']);
  expect(loadObject('Accounts').metadata.relatedLists).toHaveLength(1);
  expect(loadObject('Accounts').semantics.balance?.ui_hints).toMatchObject({ currencyField: 'currency', minorUnits: 100 });

  const widened = await draft(SQL.replace("'trial', 'active', 'closed'", "'trial', 'active', 'paused', 'closed'"));
  expect((await show(widened.importId)).diff.traits).toEqual({ kept: ['Timestampable'], gone: ['Stateful'], open: ['Stateful'] });

  const before = fs.readFileSync(file);
  const bare = await importObjects({ action: 'apply', importId: identical.importId, overwrite: true, objects: [{ name: 'Accounts' }] });
  validates(bare);
  if (bare.action !== 'apply') throw new Error('Expected apply');
  expect(bare.applied[0]?.replaced).toMatchObject({ traits: ['Timestampable', 'Stateful'], lists: ['charges'], currencies: ['balance'] });
  expect(fs.readFileSync(bare.applied[0]!.replaced!.previous!).equals(before)).toBe(true);
}, 90_000);

it('registers Remembered and returns a success reply with card that passes both response schemas', async () => {
  const start = await draft("CREATE TABLE recollections (id uuid PRIMARY KEY, user_id text NOT NULL, content text NOT NULL, inferred boolean NOT NULL DEFAULT false, created_at timestamptz DEFAULT now());");
  const view = await show(start.importId, 'Recollections');
  const proposal = view.proposals.find(item => item.trait.name === 'Remembered' && item.valid)!;
  expect(proposal).toBeDefined();
  const result = await importObjects({ action: 'apply', importId: start.importId, objects: [{ name: 'Recollections', proposals: [proposal.id] }] });
  expect(result).toMatchObject({ action: 'apply', applied: [{ name: 'Recollections', contexts: ['list', 'detail', 'card'] }] });
  validates(result);
  expect(loadObject('Recollections').traits.some(trait => trait.name === 'Remembered')).toBe(true);
});

it('accounts for the other schema files a SQL reader skips in a mixed directory', async () => {
  const source = path.join(directory, 'source');
  fs.mkdirSync(source);
  fs.writeFileSync(path.join(source, 'schema.sql'), SQL);
  fs.writeFileSync(path.join(source, 'api.json'), JSON.stringify({ openapi: '3.0.0', info: { title: 'API', version: '1' }, paths: {} }));
  const result = await importObjects({ action: 'draft', source: { path: source } });
  if (result.action !== 'draft') throw new Error('Expected a draft');
  const report = JSON.parse(fs.readFileSync(path.join(result.directory, 'report.json'), 'utf8'));
  expect(report.elements.filter((item: { file: string }) => item.file === 'api.json')).toEqual([
    { file: 'api.json', pointer: '', kind: 'schema', outcome: 'unmapped', reason: 'This source uses the sql reader, which did not read this file.' },
  ]);
});
