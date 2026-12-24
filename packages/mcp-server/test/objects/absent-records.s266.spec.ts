/**
 * s266-m01 (next step 1968): a page does not deny a record that is missing. When the grant that replaced one was not among
 * the records, the old grant's page said that it was replaced and then "No grant replaces this one."; when a product had
 * deleted a memory's record, the person's page said "No memory about … here has been removed.". Both sentences now say only
 * what the list can see, so they hold whether or not a record is missing, in HTML, React and Vue.
 */
import { vi } from 'vitest';

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dump, load } from 'js-yaml';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { handle as compose } from '../../src/tools/design.compose.js';
import { handle as generate } from '../../src/tools/code.generate.js';
import { clearObjectCache } from '../../src/objects/object-loader.js';
import { clearTraitCache } from '../../src/objects/trait-loader.js';
import { seedSchema } from '../../src/compose/workflow-assembler.js';
import { renderRecordBody } from '../../src/render/record-renderer.js';
import { seedPreviewModel } from '../../src/codegen/preview-model.js';
import { snakeToCamel } from '../../src/codegen/binding-utils.js';
import { workflowSampleRecords } from '../../src/codegen/workflow-data-emitter.js';
import { resolveRelatedLists } from '../../src/compose/related-records.js';
import type { GeneratedArtifact } from '../../src/codegen/types.js';
import type { UiSchema } from '../../src/schemas/generated.js';
import { renderGenerated } from '../product-reality/render-generated.js';

const { JSDOM } = createRequire(import.meta.url)('jsdom') as { JSDOM: new (html: string) => { window: { document: Document } } };
const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const RENDERERS = ['html', 'react', 'vue'] as const;
type Row = Record<string, any>;
const words = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();
const textOf = (node: Node): string => {
  const pieces: string[] = [];
  const visit = (current: Node) => { if (current.nodeType === 3) { if (current.textContent?.trim()) pieces.push(current.textContent); return; } current.childNodes.forEach(visit); };
  visit(node);
  return words(pieces.join(' '));
};

const previous = { objects: process.env.OODS_OBJECTS_DIR, store: process.env.MCP_SCHEMA_STORE_ROOT };
let home: string;
beforeEach(() => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'oods-s266-absent-'));
  fs.mkdirSync(path.join(home, 'objects'));
  process.env.OODS_OBJECTS_DIR = path.join(home, 'objects');
  process.env.MCP_SCHEMA_STORE_ROOT = home;
  clearTraitCache(); clearObjectCache();
});
afterEach(() => {
  for (const [key, value] of [['OODS_OBJECTS_DIR', previous.objects], ['MCP_SCHEMA_STORE_ROOT', previous.store]] as const) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
  clearTraitCache(); clearObjectCache();
  fs.rmSync(home, { recursive: true, force: true });
});

/** The shipped object without the samples `gone` picks, as a store that no longer holds them. */
function withoutSamples(object: string, gone: (sample: Row) => boolean): void {
  const definition = load(fs.readFileSync(path.join(ROOT, `objects/core/${object}.object.yaml`), 'utf8')) as { samples: Row[] };
  const kept = definition.samples.filter(sample => !gone(sample));
  expect(definition.samples.length - kept.length, object).toBe(1);
  fs.writeFileSync(path.join(home, 'objects', `${object}.object.yaml`), dump({ ...definition, samples: kept }));
  clearObjectCache();
}

/** A record's detail page in each renderer: its whole text, and one related list's. */
async function page(object: string, name: string, list: string): Promise<Record<(typeof RENDERERS)[number], { body: string; list: string }>> {
  const schema = (await compose({ object, context: 'detail', options: { transient: true } } as never) as { schema: UiSchema }).schema;
  const seed = (await seedSchema({ object } as never, compose as never))!;
  const record = workflowSampleRecords(seed).find(row => row.name === name)!;
  const established = Object.fromEntries(Object.entries(record).map(([field, value]) => [snakeToCamel(field), value]));
  const model = { ...seedPreviewModel({ schema, context: 'detail', object, workflowSchema: seed, established }), related: resolveRelatedLists(object, record) };
  const drawn: Record<string, string> = { html: renderRecordBody(schema, { objectName: object, sampleModel: model } as never) };
  for (const framework of ['react', 'vue'] as const) {
    const made = await generate({ schema, framework, profile: 'build', options: { typescript: true } } as never) as { code: string; artifact: GeneratedArtifact };
    drawn[framework] = renderGenerated(framework, made.code, model, made.artifact.actions.map(action => action.name));
  }
  return Object.fromEntries(RENDERERS.map(renderer => {
    const document = new JSDOM(drawn[renderer]!.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<script[\s\S]*?<\/script>/g, '')).window.document;
    return [renderer, { body: textOf(document.body), list: textOf(document.querySelector(`section[data-oods-list="${list}"]`)!) }];
  })) as never;
}

describe('a replaced grant\'s page', () => {
  const OLD = 'Northwind spring order replies';

  it('names the grant that replaced it while that grant is here', async () => {
    const drawn = await page('Grant', OLD, 'replaced-by');
    for (const renderer of RENDERERS) expect(drawn[renderer].list, renderer).toMatch(/^Replaced by \(1\) Northwind customer replies/);
  });

  it('says that none here replaces it once that grant is gone, never that none does', async () => {
    withoutSamples('Grant', sample => sample.replaces_name === OLD);
    const drawn = await page('Grant', OLD, 'replaced-by');
    for (const renderer of RENDERERS) {
      expect(drawn[renderer].list, renderer).toBe('Replaced by (0) No grant here replaces this one.');
      // Its own record still says it was replaced, so the two agree.
      expect(drawn[renderer].body, renderer).toContain('Replaced');
      expect(drawn[renderer].body, renderer).not.toContain('No grant replaces this one.');
    }
  });
});

describe('the page of a person whose memory has a removal time', () => {
  // The second read of 0.26.1: the memory's own page hides its words by that time alone, and this page showed them.
  it('shows none of its words, though its state still counts it among the kept ones', async () => {
    const definition = load(fs.readFileSync(path.join(ROOT, 'objects/core/Memory.object.yaml'), 'utf8')) as { samples: Row[] };
    const memory = definition.samples.find(sample => sample.status === 'active' && sample.about_name === 'Ruth Adeyemi')!;
    const said = String(memory.words);
    expect((await page('User', 'Ruth Adeyemi', 'kept-about')).html.list).toContain(said);
    memory.removed_at = '2026-11-01T08:00:00Z';
    fs.writeFileSync(path.join(home, 'objects', 'Memory.object.yaml'), dump(definition));
    clearObjectCache();
    const drawn = await page('User', 'Ruth Adeyemi', 'kept-about');
    for (const renderer of RENDERERS) { expect(drawn[renderer].list, renderer).toContain('How it was made'); expect(drawn[renderer].list, renderer).not.toContain(said); }
  });
});

describe('the page of a person whose removed memory was deleted', () => {
  it('says that no memory here is marked as removed, never that none has been removed', async () => {
    const before = await page('User', 'Ruth Adeyemi', 'removed-about');
    for (const renderer of RENDERERS) expect(before[renderer].list, renderer).toMatch(/^Removed memories about Ruth Adeyemi \(1\)/);
    withoutSamples('Memory', sample => sample.status === 'removed');
    const after = await page('User', 'Ruth Adeyemi', 'removed-about');
    for (const renderer of RENDERERS) {
      expect(after[renderer].list, renderer).toBe('Removed memories about Ruth Adeyemi (0) No memory about Ruth Adeyemi here is marked as removed.');
      expect(after[renderer].body, renderer).not.toMatch(/has been removed\./);
    }
  });
});
