import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { handle } from '../../src/tools/catalog.list.js';

// s261 (site message 55624b97): 0.24.0 shipped artifacts/structured-data/code-connect.json with no components, so
// catalog_list's full entries lost their code-connect reference and snippet without a line. This reads the shipped file
// itself, not a test copy: removing a component's reference needs this list changed on purpose.
const SHIPPED = ['Badge', 'Banner', 'Button', 'Card', 'Checkbox', 'DatePicker', 'Grid', 'Input', 'Select', 'Stack', 'Table', 'Tabs', 'Text', 'Textarea'];
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../');
const saved = process.env.MCP_CODE_CONNECT_PATH;

beforeAll(() => { delete process.env.MCP_CODE_CONNECT_PATH; });
afterAll(() => { if (saved === undefined) delete process.env.MCP_CODE_CONNECT_PATH; else process.env.MCP_CODE_CONNECT_PATH = saved; });

it('ships a Code Connect manifest with every component it shipped before', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'artifacts/structured-data/code-connect.json'), 'utf8'));
  expect(manifest.stats.componentCount).toBeGreaterThanOrEqual(SHIPPED.length);
  expect(manifest.stats.referenceCount).toBeGreaterThanOrEqual(SHIPPED.length);
  for (const name of SHIPPED) expect(manifest.components[name]?.[0]?.snippet, name).toBeTruthy();
});

it('gives each of those components a code-connect reference and snippet in catalog_list full entries', async () => {
  const entries = new Map<string, any>();
  for (const page of [1, 2, 3]) {
    const output = await handle({ detail: 'full', page, pageSize: 50 } as never) as any;
    for (const component of output.components) entries.set(component.name, component);
  }
  for (const name of SHIPPED) {
    expect(entries.get(name)?.codeReferences?.some((ref: any) => ref.kind === 'code-connect'), name).toBe(true);
    expect(entries.get(name)?.codeSnippet, name).toBeTruthy();
  }
});
