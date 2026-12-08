import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser } from 'playwright';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { scanAxe } from '../../../../scripts/product-reality/s256-axe.js';
import { handle as compose } from '../../src/tools/design.compose.js';
import { handle as generate } from '../../src/tools/code.generate.js';
import { reloadDefinitions } from '../../src/tools/object.register.js';
import type { UiSchema } from '../../src/schemas/generated.js';

const cases = (['A', 'B'] as const).flatMap(brand =>
  (['light', 'dark', 'hc'] as const).flatMap(theme => [1440, 390].map(width => ({ brand, theme, width }))));
const out = process.env.S260_ARCHIVED_OUTPUT_DIR;
const rows: Array<{ brand: string; theme: string; width: number; picture?: string; violations: string[] }> = [];
let browser: Browser;
let home: string;
let schema: UiSchema;

beforeAll(async () => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), 's260-archived-'));
  vi.stubEnv('MCP_SCHEMA_STORE_ROOT', path.join(home, 'schemas'));
  vi.stubEnv('OODS_OBJECTS_DIR', fileURLToPath(new URL('../fixtures/s259-names', import.meta.url)));
  reloadDefinitions();
  const result = await compose({ object: 'Parcel', context: 'list', options: { transient: true } });
  expect(result.status, JSON.stringify(result.errors)).toBe('ok');
  schema = result.schema;
  browser = await chromium.launch();
  if (out) fs.mkdirSync(out, { recursive: true });
}, 30_000);

afterAll(async () => {
  await browser?.close();
  vi.unstubAllEnvs();
  reloadDefinitions();
  fs.rmSync(home, { force: true, recursive: true });
  if (out) fs.writeFileSync(path.join(out, 'observations.json'), JSON.stringify(rows, null, 2) + '\n');
}, 30_000);

it.each(cases)('brand $brand $theme $width shows a readable archived row', async ({ brand, theme, width }) => {
  const result = await generate({ schema, framework: 'html', profile: 'build', options: { brand, theme } });
  expect(result.status, JSON.stringify(result.errors)).toBe('ok');
  const page = await browser.newPage({ viewport: { width, height: 1000 }, forcedColors: theme === 'hc' ? 'active' : 'none' });
  const identity = `${brand}-${theme}-${width}`;
  try {
    await page.setContent(result.code);
    await page.getByRole('tab', { name: 'Archived' }).first().click();
    const archived = page.locator('[data-oods-component="ArchivedRowOverlay"][data-archived="true"]').first();
    await archived.waitFor();
    expect(await archived.innerText()).toContain('Rug for Eli');
    const picture = out && brand === 'A' && theme !== 'hc' ? `archive-${identity}.png` : undefined;
    if (picture) await archived.screenshot({ path: path.join(out!, picture) });
    const axe = await scanAxe(page, identity);
    rows.push({ brand, theme, width, ...(picture ? { picture } : {}), violations: axe.violations.map(rule => rule.id) });
    expect(axe.violations, JSON.stringify(axe.violations)).toEqual([]);
  } finally {
    await page.close();
  }
}, 30_000);
