import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { handle as importObjects } from '../../src/tools/object.import.js';
import { reloadDefinitions } from '../../src/tools/object.register.js';
import { handle as compose } from '../../src/tools/design.compose.js';
import { handle as generate } from '../../src/tools/code.generate.js';
import { resolveFieldProps } from '../../src/codegen/binding-utils.js';
import { composeObject } from '../../src/objects/trait-composer.js';
import { populateObjectSchema } from '../../src/compose/object-slot-filler.js';
import type { UiSchema } from '../../src/schemas/generated.js';
import type { SourceInput } from '../../src/importer/source.js';
import { renderGenerated } from '../product-reality/render-generated.js';

let folder: string;
beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'oods-s256-form-rules-'));
  for (const [key, directory] of Object.entries({
    OODS_FOUNDRY_HOME: 'home', OODS_OBJECTS_DIR: 'objects', OODS_TRAITS_DIR: 'traits', MCP_SCHEMA_STORE_ROOT: 'store',
  })) vi.stubEnv(key, path.join(folder, directory));
  reloadDefinitions();
});
afterEach(() => {
  vi.unstubAllEnvs();
  reloadDefinitions();
  fs.rmSync(folder, { recursive: true, force: true });
});
async function form(source: SourceInput, object: string) {
  const draft = await importObjects({ action: 'draft', source });
  if (draft.action !== 'draft') throw new Error('Expected a draft');
  const accepted = await importObjects({ action: 'apply', importId: draft.importId, objects: [{ name: object }] });
  expect(accepted.action).toBe('apply');
  const composed = await compose({ object, context: 'form', options: { transient: true } });
  expect(composed.status, JSON.stringify(composed.errors)).toBe('ok');
  return composed.schema;
}

it('imports text limits and numeric bounds and draws them as native fields in all three renderers', async () => {
  const schema = await form({ format: 'sql',
    content: 'CREATE TABLE limits (id integer PRIMARY KEY, name varchar(8) NOT NULL, seats integer CHECK (seats > 0 AND seats <= 500), price numeric CHECK (price >= 0));',
  }, 'Limits');
  expect(schema.objectSchema).toMatchObject({ name: { maxLength: 8, required: true }, seats: { minimum: 1, maximum: 500 }, price: { minimum: 0 } });
  for (const framework of ['html', 'react', 'vue'] as const) {
    const app = await generate({ schema, framework, profile: 'build' });
    expect(app.status, JSON.stringify(app.errors)).toBe('ok');
    const markup = framework === 'html' ? app.code : renderGenerated(framework, app.code, {}, app.artifact!.actions.map(action => action.name));
    expect(markup).toMatch(/\bmaxlength="8"/i);
    expect(markup).toMatch(/\bmin="1"/i);
    expect(markup).toMatch(/\bmax="500"/i);
    expect(markup).toMatch(/\bmin="0"/i);
    expect(markup).toMatch(/\bstep="any"/i);
  }
});

it('preserves a pattern’s search semantics and says why a pattern the browser cannot compile is skipped', async () => {
  const schema = await form({ format: 'openapi', content: JSON.stringify({
    openapi: '3.0.3', info: { title: 'Validation', version: '1.0.0' }, paths: {},
    components: { schemas: { TeamFields: { type: 'object', required: ['code', 'legacy'], properties: {
      code: { type: 'string', pattern: '^[A-Z]', minLength: 2, maxLength: 12 },
      legacy: { type: 'string', pattern: '[\\w-]' },
    } } } },
  }) }, 'TeamFields');
  for (const framework of ['html', 'react', 'vue'] as const) {
    const app = await generate({ schema, framework, profile: 'build' });
    expect(app.status, JSON.stringify(app.errors)).toBe('ok');
    expect(app.warnings).toEqual(expect.arrayContaining([expect.objectContaining({ message: expect.stringContaining('ignore the pattern for "legacy"') })]));
    const markup = framework === 'html' ? app.code : renderGenerated(framework, app.code, {}, app.artifact!.actions.map(action => action.name));
    expect(markup).toContain('pattern="[\\s\\S]*(?:^[A-Z])[\\s\\S]*"');
    expect(markup).toMatch(/\bminlength="2"/i);
    expect(markup).not.toContain('pattern="[\\w-]"');
  }
});

it('leaves explicit control attributes alone and carries text-area lengths', () => {
  expect(resolveFieldProps({ id: 'body', component: 'Textarea', props: { field: 'body', maxLength: 16 } },
    { body: { type: 'string', required: true, maxLength: 80, minLength: 3, pattern: 'body' } }))
    .toEqual({ required: true, minLength: 3 });
  expect(resolveFieldProps({ id: 'price', component: 'Input', props: { field: 'price', min: '3' } },
    { price: { type: 'number', required: false, minimum: 0 } }))
    .toMatchObject({ type: 'number', step: 'any' });
});

it('resolves the team’s Labelled length and required-description parameters', () => {
  const object = composeObject({
    object: { name: 'TeamLabel', version: '1.0.0', domain: 'test', description: 'A team label.' },
    traits: [{ name: 'content/Labelled', parameters: { maxLabelLength: 16, maxDescriptionLength: 40, requireDescription: true } }],
    schema: {}, semantics: {}, tokens: {}, metadata: {},
  });
  const target = { version: '2026.02', screens: [{ id: 'root', component: 'Stack' }] } as UiSchema;
  populateObjectSchema(target, object.schema, object.semantics, object.traits);
  expect(target.objectSchema).toMatchObject({
    label: { required: true, maxLength: 16 },
    description: { required: true, maxLength: 40 },
  });
});
