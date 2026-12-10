import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ToolError } from '../../src/errors/tool-error.js';
import { listObjects } from '../../src/objects/object-loader.js';
import { handle as register, reloadDefinitions } from '../../src/tools/object.register.js';
import { handle as generate } from '../../src/tools/code.generate.js';
import { handle as compose } from '../../src/tools/design.compose.js';

const { throwsOnDetail } = vi.hoisted(() => ({ throwsOnDetail: { value: false } }));
vi.mock('../../src/tools/design.compose.js', async importOriginal => {
  const actual = await importOriginal<typeof import('../../src/tools/design.compose.js')>();
  return {
    ...actual,
    handle: (input: Parameters<typeof actual.handle>[0]) => {
      if (throwsOnDetail.value && input.context === 'detail') {
        throw new ToolError('OODS-V221', 'The detail page lacks a fact.');
      }
      return actual.handle(input);
    },
  };
});

const approval = fs.readFileSync(new URL('../fixtures/s259-approval/SpendApproval.object.yaml', import.meta.url), 'utf8');
let home: string;
let objects: string;

beforeEach(() => {
  throwsOnDetail.value = false;
  home = fs.mkdtempSync(path.join(os.tmpdir(), 's260-register-'));
  objects = path.join(home, 'objects');
  fs.mkdirSync(objects);
  vi.stubEnv('OODS_OBJECTS_DIR', objects);
  vi.stubEnv('MCP_SCHEMA_STORE_ROOT', path.join(home, 'store'));
  reloadDefinitions();
});

afterEach(() => {
  vi.unstubAllEnvs();
  reloadDefinitions();
  fs.rmSync(home, { force: true, recursive: true });
});

it('reports a thrown compose error against its context and still checks every other context', async () => {
  throwsOnDetail.value = true;
  await expect(register({ yaml: approval })).rejects.toMatchObject({
    opiCode: 'OODS-V215',
    details: {
      contexts: ['list', 'detail', 'form', 'timeline', 'card', 'inline', 'workflow'].map(context => ({
        context, status: context === 'detail' ? 'error' : 'ok',
        messages: context === 'detail' ? ['OODS-V221: The detail page lacks a fact.'] : [],
      })),
    },
  });
  expect(fs.readdirSync(objects)).toEqual([]);
  expect(listObjects()).not.toContain('SpendApproval');
});

it('restores the bytes of the working definition when its overwrite is refused', async () => {
  const previous = await register({ yaml: approval });
  const bytes = fs.readFileSync(previous.file);
  throwsOnDetail.value = true;
  await expect(register({ yaml: approval + '# The proposed replacement\n', overwrite: true })).rejects.toMatchObject({ opiCode: 'OODS-V215' });
  expect(fs.readFileSync(previous.file)).toEqual(bytes);
  expect(listObjects()).toContain('SpendApproval');
});

// s261 (next step 1929): a fact bound only to a field declared unavailable is one the record keeps none of, so the
// approval registers and warns OODS-V222 where an answer is given, as IMPORTING-OBJECTS.md promises. Before 0.25.0 it
// was refused (OODS-V221) and the registration removed; tests (a) and (b) keep the refused registration's guarantee.
it('registers an approval whose record keeps none of a fact, and warns where an answer is given', async () => {
  const yaml = approval.replace('name: SpendApproval', 'name: ShownUnavailable')
    .replace(/^schema:\n/m, 'schema:\n  shown:\n    type: string\n    required: false\n    unavailable: true\n    description: The source withholds what was shown.\n')
    .replace(/^    shown: .*\n/gm, '');
  expect(yaml).toContain('    unavailable: true');
  const registered = await register({ yaml });
  expect(registered).toMatchObject({ kind: 'object', name: 'ShownUnavailable', status: 'created' });
  expect(registered.contexts).toEqual(['list', 'detail', 'form', 'timeline', 'card', 'inline', 'workflow'].map(context => ({ context, status: 'ok', messages: [] })));
  expect(fs.readdirSync(objects)).toEqual(['ShownUnavailable.object.yaml']);
  expect(listObjects()).toContain('ShownUnavailable');
  for (const context of ['list', 'detail', 'form', 'timeline', 'card', 'inline', 'workflow'] as const) {
    const result = await compose({ object: 'ShownUnavailable', context, options: { transient: true } });
    expect(result.status, `${context}: ${JSON.stringify(result.errors)}`).toBe('ok');
    const v222 = (result.warnings ?? []).filter(warning => warning.code === 'OODS-V222').map(warning => warning.message);
    // Only a screen where an answer is given asks for the facts: the detail, the form, and a workflow's detail and form
    // screens (a workflow lists each screen's warnings).
    expect(v222, context).toEqual(Array(context === 'workflow' ? 2 : ['detail', 'form'].includes(context) ? 1 : 0).fill(
      "ShownUnavailable's approvals do not keep exactly what was shown, so the screen where an answer is given cannot show it: the person answering sees only what the record keeps. Bind the Decision field for each to a field the source keeps."));
  }
  const list = await compose({ object: 'ShownUnavailable', context: 'list', options: { transient: true } });
  const html = await generate({ schema: list.schema, framework: 'html', profile: 'build' });
  expect(html.status, JSON.stringify(html.errors)).toBe('ok');
});
