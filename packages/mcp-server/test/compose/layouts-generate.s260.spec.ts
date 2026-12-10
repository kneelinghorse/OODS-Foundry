import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { handle as generate } from '../../src/tools/code.generate.js';
import { handle as compose } from '../../src/tools/design.compose.js';
import { reloadDefinitions } from '../../src/tools/object.register.js';
import type { UiElement } from '../../src/schemas/generated.js';

const approvals = ['Approval', 'SpendApproval', 'SpendApprovalAuditable'];
const cases = [
  ...[...approvals, 'Grant', 'Task'].map(object => ({ object, context: 'workflow', layout: 'detail' })),
  ...[...approvals, 'Task'].flatMap(object => ['workflow', 'timeline', 'card'].map(context => ({ object, context, layout: 'list' }))),
  { object: 'Approval', context: 'detail', layout: 'form' },
  ...['list', 'inline', 'workflow'].map(context => ({ object: 'Grant', context, layout: 'form' })),
  ...['dashboard', 'landing'].map(layout => ({ object: 'Approval', context: 'form', layout })),
] as const;
const nodes = (node: UiElement): UiElement[] => [node, ...(node.children ?? []).flatMap(nodes)];
let home: string;

beforeAll(() => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), 's260-layouts-'));
  const objects = path.join(home, 'objects');
  fs.mkdirSync(objects);
  for (const object of approvals.slice(1)) {
    fs.copyFileSync(new URL(`../fixtures/s259-approval/${object}.object.yaml`, import.meta.url), path.join(objects, `${object}.object.yaml`));
  }
  vi.stubEnv('OODS_OBJECTS_DIR', objects);
  vi.stubEnv('MCP_SCHEMA_STORE_ROOT', path.join(home, 'store'));
  reloadDefinitions();
});

afterAll(() => {
  vi.unstubAllEnvs();
  reloadDefinitions();
  fs.rmSync(home, { force: true, recursive: true });
});

it.each(cases)('$object/$context in $layout composes a description that generates', async ({ object, context, layout }) => {
  const result = await compose({ object, context, layout, options: { transient: true } } as never);
  expect(result.status, JSON.stringify(result.errors)).toBe('ok');
  if (object === 'Approval' && context === 'detail') {
    const bound = result.schema.screens.flatMap(nodes).map(node => node.props?.field);
    for (const field of ['subject_type', 'answered_by_id', 'answered_by_name', 'answered_by_kind']) expect(result.schema.objectSchema).toHaveProperty(field);
    // s261 (settled 2.2): whoever answered reads as one row, by name; the id stays in the record and no node binds it.
    for (const field of ['subject_type', 'answered_by_kind']) expect(bound).toContain(field);
    expect(bound.filter(field => field === 'answered_by_name')).toHaveLength(1);
    expect(bound).not.toContain('answered_by_id');
  }
  for (const framework of ['html', 'react', 'vue'] as const) {
    const output = await generate({ schema: result.schema, framework, profile: 'build' });
    expect(output.status, `${framework}: ${JSON.stringify(output.errors)}`).toBe('ok');
  }
}, 30_000);
