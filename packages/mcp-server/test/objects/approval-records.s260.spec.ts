import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { enforceApprovalFacts } from '../../src/compose/approval-facts.js';
import { loadObject } from '../../src/objects/object-loader.js';
import { composeObject } from '../../src/objects/trait-composer.js';
import { renderRecordBody } from '../../src/render/record-renderer.js';
import { handle as generate } from '../../src/tools/code.generate.js';
import { handle as compose } from '../../src/tools/design.compose.js';
import { handle as importObjects } from '../../src/tools/object.import.js';
import { reloadDefinitions } from '../../src/tools/object.register.js';
import type { UiElement, UiSchema } from '../../src/schemas/generated.js';
import { renderGenerated, runGeneratedStore } from '../product-reality/render-generated.js';

const fixtures = fileURLToPath(new URL('../fixtures/s260-approval/', import.meta.url));
const nodes = (node: UiElement): UiElement[] => [node, ...(node.children ?? []).flatMap(nodes)];
const all = (schema: UiSchema) => schema.screens.flatMap(nodes);
const composeOf = async (object: string, context: string) => {
  const output = await compose({ object, context, options: { transient: true } } as never);
  expect(output.status, JSON.stringify(output.errors)).toBe('ok');
  return output.schema;
};
const generateOf = (schema: UiSchema, framework: 'html' | 'react' | 'vue') =>
  generate({ schema, framework, profile: 'build', options: { typescript: true, styling: 'tokens' } });

let home: string;
let objects: string;
beforeEach(() => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), 's260-approvals-'));
  objects = path.join(home, 'objects');
  fs.mkdirSync(objects);
  vi.stubEnv('OODS_OBJECTS_DIR', objects);
  vi.stubEnv('MCP_SCHEMA_STORE_ROOT', path.join(home, 'store'));
  vi.stubEnv('OODS_FOUNDRY_HOME', path.join(home, 'foundry'));
  reloadDefinitions();
});

afterEach(() => {
  vi.unstubAllEnvs();
  reloadDefinitions();
  fs.rmSync(home, { force: true, recursive: true });
});

function useFixtures(group: 'keyed' | 'kept') {
  const folder = path.join(fixtures, group);
  for (const name of fs.readdirSync(folder).filter(name => name.endsWith('.yaml'))) {
    fs.copyFileSync(path.join(folder, name), path.join(objects, name));
  }
  reloadDefinitions();
}

it('shows Not recorded specifically for the unknown kind of answerer in every renderer', async () => {
  const schema = await composeOf('Approval', 'detail');
  const waiting = loadObject('Approval').samples!.find(sample => sample.status === 'waiting')!;
  expect(waiting).toBeDefined();
  for (const framework of ['html', 'react', 'vue'] as const) {
    const generated = await generateOf(schema, framework);
    expect(generated.status, JSON.stringify(generated.errors)).toBe('ok');
    const markup = framework === 'html'
      ? renderRecordBody(schema, { objectName: 'Approval', sampleModel: waiting } as never)
      : renderGenerated(framework, generated.code, waiting, generated.artifact!.actions.map(action => action.name));
    const text = markup.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
    expect(text, framework).toMatch(/Kind of answerer\s+Not recorded/);
  }
}, 30_000);

it('uses the declared approval key across list, form, detail and the generated store', async () => {
  useFixtures('keyed');
  const object = 'SpendApprovalAuditable';
  const workflow = await composeOf(object, 'workflow');
  const list = await composeOf(object, 'list');
  const form = await composeOf(object, 'form');
  const detail = await composeOf(object, 'detail');
  expect(workflow.workflow?.data.idField).toBe('approval_id');
  expect(all(list).find(node => node.collection?.source === 'rows')?.collection?.keyField).toBe('approval_id');
  expect(all(form).filter(node => node.props?.field === 'approval_id')).toEqual([]);

  const sample = loadObject(object).samples![0]!;
  const html = await generateOf(detail, 'html');
  expect(html.status, JSON.stringify(html.errors)).toBe('ok');
  expect(renderRecordBody(detail, { objectName: object, sampleModel: sample } as never)).not.toMatch(/Approval reference not resolved/i);

  const app = await generateOf(workflow, 'react');
  expect(app.status, JSON.stringify(app.errors)).toBe('ok');
  const pairs = runGeneratedStore(app.artifact!.files, `
    const approvals = store.createStore({ latency: 0 });
    const records = approvals.list({ pageSize: 1000 }).records;
    const sharedAsker = records.find(record => records.filter(other => other.requested_by_id === record.requested_by_id).length > 1);
    const siblings = records.filter(record => record.requested_by_id === sharedAsker.requested_by_id);
    process.stdout.write(JSON.stringify(siblings.map(record => approvals.get(record.approval_id).approval_id)));
  `) as string[];
  expect(pairs.length).toBeGreaterThan(1);
  expect(new Set(pairs).size).toBe(pairs.length);
}, 30_000);

it('keeps the composed schemas of the unmarked approval, Note and Order', async () => {
  useFixtures('kept');
  // SHA-256 prefixes from the 0.23.0 composer, except where a line says what moved. In particular, a label or foreign key must stay on the form.
  const baseline = {
    // s266-m01: Stateful 2.5.3 rewrites state_history's description, which these four carry; nothing else in them moves (0.23.0:
    // f1cb3e563e1c, 1d1a134ecb4d, 6b25a2cbe988, 57f15d7aab10).
    SpendApprovalAuditable: { form: 'd32518a68622', detail: 'd4a3a559b6cd', list: 'c97d0758ba80', workflow: '49fa7056f72f' },
    Note: { form: 'c814daa0335b', detail: '0e85fcc14f3d', list: '28a7b5d1f661' },
    Order: { form: 'e025274a6521', detail: '664ddc2ee961', list: '82af8b9b6ad8' },
  };
  for (const [object, contexts] of Object.entries(baseline)) {
    for (const [context, hash] of Object.entries(contexts)) {
      const schema = await composeOf(object, context);
      expect(createHash('sha256').update(JSON.stringify(schema)).digest('hex').slice(0, 12), `${object}/${context}`).toBe(hash);
    }
  }
});

it('uses a nonconventional imported primary key and leaves a typed string key available to edit', async () => {
  const sql = 'CREATE TABLE shipments (tracking_code text PRIMARY KEY, account_id uuid NOT NULL, name text NOT NULL);';
  const draft = await importObjects({ action: 'draft', source: { name: 'shipments.sql', content: sql } } as never);
  const manifest = JSON.parse(fs.readFileSync(path.join(draft.directory, 'import.json'), 'utf8'));
  const [{ name }] = manifest.drafts;
  await importObjects({ action: 'apply', importId: draft.importId, objects: [{ name, proposals: [] }] } as never);
  const list = await composeOf(name, 'list');
  const form = await composeOf(name, 'form');
  expect(all(list).find(node => node.collection?.source === 'rows')?.collection?.keyField).toBe('tracking_code');
  expect(all(form).some(node => node.component === 'Input' && node.props?.field === 'tracking_code')).toBe(true);
}, 30_000);

it('gives every fact the same nearest-to-farthest place order in V221 and its details', async () => {
  useFixtures('kept');
  const schema = JSON.parse(fs.readFileSync(path.join(fixtures, 'kept', 'SpendApprovalAuditable.workflow.0.22.0.json'), 'utf8')) as UiSchema;
  const object = 'SpendApprovalAuditable';
  const places = ['in a tab panel the answer is not in', 'on another screen'];
  const facts = ['the thing', 'exactly what was shown', 'the level', 'the meaning', 'who is asking', 'who it is asked for'];
  const output = await generateOf(schema, 'react');
  expect(output.errors?.[0]).toMatchObject({
    code: 'OODS-V221', message: expect.stringContaining(facts.map(fact => `${fact} is ${places.join(' and ')}`).join('; ')),
  });
  expect(() => enforceApprovalFacts(schema, composeObject(loadObject(object)))).toThrow(expect.objectContaining({
    opiCode: 'OODS-V221', details: expect.objectContaining({ where: Object.fromEntries(facts.map(fact => [fact, places])) }),
  }));
});
