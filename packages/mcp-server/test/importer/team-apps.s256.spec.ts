import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handle as importObjects, readHandle } from '../../src/tools/object.import.js';
import { reloadDefinitions } from '../../src/tools/object.register.js';
import { handle as compose } from '../../src/tools/design.compose.js';
import { handle as generate } from '../../src/tools/code.generate.js';
import { nullableDisplayExpression, resolveFrameworkChildContent, resolveFrameworkRecipeProps } from '../../src/codegen/binding-utils.js';
import { loadObject } from '../../src/objects/object-loader.js';
import { compositionObject } from '../../src/codegen/screen-shell.js';
import { typecheckWorkflow } from '../product-reality/workflow-typecheck.js';

let folder: string;
beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'oods-s256-team-apps-'));
  for (const [key, subdir] of Object.entries({
    OODS_FOUNDRY_HOME: 'home', OODS_OBJECTS_DIR: 'objects', OODS_TRAITS_DIR: 'traits', MCP_SCHEMA_STORE_ROOT: 'store',
  })) vi.stubEnv(key, path.join(folder, subdir));
  reloadDefinitions();
});
afterEach(() => {
  vi.unstubAllEnvs();
  reloadDefinitions();
  fs.rmSync(folder, { recursive: true, force: true });
});

async function importSql(name: string, content: string) {
  const draft = await importObjects({ action: 'draft', source: { format: 'sql', content } });
  if (draft.action !== 'draft') throw new Error('Expected draft');
  const view = await readHandle({ action: 'show', importId: draft.importId, object: name });
  if (view.action !== 'show') throw new Error('Expected show');
  await importObjects({ action: 'apply', importId: draft.importId, objects: [{ name, proposals: view.proposals.filter(proposal => proposal.valid).map(proposal => proposal.id) }] });
}

describe('teams can build screens from nullable imported records', () => {
  it('normalizes nullable display props and leaves ordinary and nullable archive props alone', () => {
    const fields = { title: { type: 'string?', required: false }, status: { type: 'string?', required: false, enum: ['open', 'closed'] },
      archived_at: { type: 'datetime?', required: false } };
    const badge = { id: 'badge', component: 'StatusBadge', props: { field: 'status' } };
    expect(resolveFrameworkRecipeProps({ id: 'head', component: 'DetailHeader', props: { titleField: 'title' } }, fields).bindings)
      .toContainEqual(expect.objectContaining({ targetProp: 'title', expression: '(title ?? undefined)' }));
    expect(resolveFrameworkRecipeProps(badge, fields).bindings).toContainEqual(expect.objectContaining({ targetProp: 'content', expression: expect.stringMatching(/status\) \?\? undefined\)$/) }));
    expect(resolveFrameworkChildContent(badge, fields)).toMatchObject({ propName: 'status', fieldName: '(status ?? undefined)' });
    expect(resolveFrameworkRecipeProps({ id: 'archive', component: 'ArchiveSummary', props: { archivedAtField: 'archived_at' } }, fields).bindings)
      .toContainEqual(expect.objectContaining({ targetProp: 'archivedAt', expression: 'archivedAt' }));
    expect(nullableDisplayExpression('optionalTitle', { type: 'string', required: false })).toBe('optionalTitle');
  });

  it('strictly builds a workflow, detail and list from a SQL record with nullable display fields and states', async () => {
    const content = fs.readFileSync(new URL('../fixtures/s256-team/nullable-accounts.sql', import.meta.url), 'utf8');
    await importSql('Accounts', content);
    for (const context of ['workflow', 'detail', 'list'] as const) {
      const composition = await compose({ object: 'Accounts', context, options: { transient: true } });
      expect(composition.status, JSON.stringify(composition.errors)).toBe('ok');
      for (const framework of ['react', 'vue'] as const) {
        const app = await generate({ schema: composition.schema, framework, profile: 'build',
          options: { typescript: true, ...(context === 'workflow' ? {} : { output: 'application' }) } });
        expect(app.status, JSON.stringify(app.errors)).toBe('ok');
        const check = typecheckWorkflow(app.artifact!);
        expect(check.status, context + '/' + framework + '\n' + check.stdout + check.stderr).toBe(0);
      }
    }
  }, 120_000);
});

it('an imported users table has its own seed records and compiles in both list apps', async () => {
  await importSql('Users', "CREATE TABLE users (id integer PRIMARY KEY, email text NOT NULL, display_name text);");
  const composed = await compose({ object: 'Users', context: 'list', options: { transient: true } });
  expect(composed.status, JSON.stringify(composed.errors)).toBe('ok');
  expect(composed.schema.screens[0]!.meta?.label).toBe('Users');
  expect(compositionObject(composed.schema)).toBe('Users');
  for (const framework of ['react', 'vue'] as const) {
    const result = await generate({ schema: composed.schema, framework, profile: 'build', options: { typescript: true, output: 'application' } });
    expect(result.status, JSON.stringify(result.errors)).toBe('ok');
    const app = result.artifact!.files.find(file => file.path === (framework === 'react' ? 'src/App.tsx' : 'src/App.vue'))!.contents;
    for (const row of loadObject('Users').samples ?? []) expect(app).toContain(JSON.stringify(row.email));
    expect(app).not.toContain('Created the Northwind Traders workspace');
    const check = typecheckWorkflow(result.artifact!);
    expect(check.status, check.stdout + check.stderr).toBe(0);
  }
}, 60_000);
