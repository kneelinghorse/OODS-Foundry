import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ToolError } from '../../src/errors/tool-error.js';
import { listObjects } from '../../src/objects/object-loader.js';
import { handle as register, reloadDefinitions } from '../../src/tools/object.register.js';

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

it('removes an approval whose unavailable fact makes its compositions throw', async () => {
  const yaml = approval.replace('name: SpendApproval', 'name: ShownUnavailable')
    .replace(/^schema:\n/m, 'schema:\n  shown:\n    type: string\n    required: false\n    unavailable: true\n    description: The source withholds what was shown.\n')
    .replace(/^    shown: .*\n/gm, '');
  expect(yaml).toContain('    unavailable: true');
  await expect(register({ yaml })).rejects.toMatchObject({
    opiCode: 'OODS-V215',
    details: { contexts: expect.arrayContaining(['detail', 'form', 'workflow'].map(context => ({
      context, status: 'error', messages: [expect.stringMatching(/^OODS-V221:/)],
    }))) },
  });
  expect(fs.readdirSync(objects)).toEqual([]);
  expect(listObjects()).not.toContain('ShownUnavailable');
});
