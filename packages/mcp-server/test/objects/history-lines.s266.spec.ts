/**
 * s266-m01 (next steps 1968 and 1969): a record's history lines, and what a page is sent of a record. In 0.26.0:
 * - the timeline left out each line dated by `timestamp` (the name Stateful documented), with no date or with no state,
 *   while the detail page showed them;
 * - a generated app's store deleted the same lines from the record on its next saved change;
 * - an HTML list held each whole record in its page source, and a preview its whole model, so both carried a line's
 *   `transition_metadata` and a removed memory's words, which no page shows; the copies of other objects' records in a
 *   generated app carried them too;
 * - Stateful's text said that the whole log is rendered, and named neither `title` nor `at`.
 * Two team objects hold it in HTML, React and Vue (fixtures/s266-history): ServiceCall writes its lines in every way, and
 * HouseholdNote is a memory under the team's own names whose store still sends a forgotten note's words.
 */
import { vi } from 'vitest';

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dump, load } from 'js-yaml';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { historyLineForPages, recordCollectionEvents, recordMatchesSearch } from '@oods/component-contracts';
import { handle as compose } from '../../src/tools/design.compose.js';
import { handle as generate } from '../../src/tools/code.generate.js';
import { handle as validate } from '../../src/tools/object.validate.js';
import { clearObjectCache } from '../../src/objects/object-loader.js';
import { clearTraitCache, loadTrait } from '../../src/objects/trait-loader.js';
import { seedSchema } from '../../src/compose/workflow-assembler.js';
import { renderRecordBody } from '../../src/render/record-renderer.js';
import { componentRenderers } from '../../src/render/component-map.js';
import { seedPreviewModel } from '../../src/codegen/preview-model.js';
import { snakeToCamel } from '../../src/codegen/binding-utils.js';
import { workflowSampleRecords } from '../../src/codegen/workflow-data-emitter.js';
import type { GeneratedArtifact } from '../../src/codegen/types.js';
import type { UiSchema } from '../../src/schemas/generated.js';
import { renderGenerated, runGeneratedStore } from '../product-reality/render-generated.js';

const { JSDOM } = createRequire(import.meta.url)('jsdom') as { JSDOM: new (html: string, options?: Record<string, unknown>) => { window: Window & typeof globalThis } };
const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const FIXTURES = fileURLToPath(new URL('../fixtures/s266-history/', import.meta.url));
const RENDERERS = ['html', 'react', 'vue'] as const;
type Row = Record<string, any>;
const words = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();
const documentOf = (html: string) => new JSDOM(html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<script[\s\S]*?<\/script>/g, '')).window.document;
/** The four lines of "Boiler at Harbour Street", as its pages name them, in the order they happened. */
const LINES = ['Logged', 'Reason added later', 'Part ordered', 'Visit Booked'];
/** What the team keeps beside its lines, and a forgotten note's words: no page shows any of it. */
const QUIET = /QUIET(?:SOURCE|NOTE|ACTOR)/, HIDDEN = /HIDDEN(?:WORDS|SOURCE|STATEMENT|LEAVES)/;

const previous = { objects: process.env.OODS_OBJECTS_DIR, store: process.env.MCP_SCHEMA_STORE_ROOT };
let home: string;
const schemas: Record<string, UiSchema> = {};
const seeds: Record<string, UiSchema> = {};
const stores: Record<string, GeneratedArtifact['files']> = {};

async function composed(object: string, context: string): Promise<UiSchema> {
  const result = await compose({ object, context, options: { transient: true } } as never) as { status: string; schema: UiSchema; errors?: unknown };
  expect(result.status, `${object} ${context}: ${JSON.stringify(result.errors)}`).toBe('ok');
  return result.schema;
}
async function generated(schema: UiSchema, framework: string, options: Record<string, unknown> = {}) {
  const result = await generate({ schema, framework, profile: 'build', options: { typescript: true, ...options } } as never) as { status: string; code: string; artifact: GeneratedArtifact; errors?: unknown };
  expect(result.status, `${framework}: ${JSON.stringify(result.errors)}`).toBe('ok');
  return result;
}

beforeAll(async () => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'oods-s266-history-'));
  const objects = path.join(home, 'objects');
  fs.mkdirSync(objects);
  for (const file of fs.readdirSync(FIXTURES)) fs.copyFileSync(path.join(FIXTURES, file), path.join(objects, file));
  // A line that names its actor as many audit logs do: a record of its own, with an address no page prints.
  const call = load(fs.readFileSync(path.join(objects, 'ServiceCall.object.yaml'), 'utf8')) as { samples: Row[] };
  call.samples[0]!.state_history[0].actor = { name: 'Ada Berg', email: 'QUIETACTOR' };
  fs.writeFileSync(path.join(objects, 'ServiceCall.object.yaml'), dump(call));
  // The shipped Memory, with a removed memory whose product still sends its words: an app that lists memories copies them.
  const memory = load(fs.readFileSync(path.join(ROOT, 'objects/core/Memory.object.yaml'), 'utf8')) as { samples: Row[] };
  Object.assign(memory.samples.find(sample => sample.status === 'removed')!, { words: 'HIDDENWORDS', source_note: 'HIDDENSOURCE', persons_statement: 'HIDDENSTATEMENT', removing_leaves: 'HIDDENLEAVES' });
  for (const sample of memory.samples) for (const line of sample.state_history ?? []) line.transition_metadata = { source: 'QUIETSOURCE' };
  fs.writeFileSync(path.join(objects, 'Memory.object.yaml'), dump(memory));
  process.env.OODS_OBJECTS_DIR = objects;
  process.env.MCP_SCHEMA_STORE_ROOT = home;
  clearTraitCache(); clearObjectCache();
  for (const object of ['ServiceCall', 'HouseholdNote']) {
    for (const context of ['list', 'detail', 'card', 'timeline', 'inline', 'workflow']) schemas[`${object} ${context}`] = await composed(object, context);
    seeds[object] = (await seedSchema({ object } as never, compose as never))!;
    stores[object] = (await generated(schemas[`${object} workflow`]!, 'react')).artifact.files;
  }
});

afterAll(() => {
  for (const [key, value] of [['OODS_OBJECTS_DIR', previous.objects], ['MCP_SCHEMA_STORE_ROOT', previous.store]] as const) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
  clearTraitCache(); clearObjectCache();
  fs.rmSync(home, { recursive: true, force: true });
});

/** One sample's page in each renderer, drawn from the model a preview gives it. */
async function pages(object: string, context: string, id: string): Promise<Record<(typeof RENDERERS)[number], string>> {
  const schema = schemas[`${object} ${context}`]!, seed = seeds[object]!;
  const record = workflowSampleRecords(seed).find(row => Object.values(row).includes(id))!;
  const established: Record<string, unknown> = Object.fromEntries(Object.entries(record).map(([field, value]) => [snakeToCamel(field), value]));
  if (context === 'timeline') established.events = recordCollectionEvents(record);
  const model = seedPreviewModel({ schema, context, object, workflowSchema: seed, established });
  const drawn = { html: renderRecordBody(schema, { objectName: object, sampleModel: model } as never) } as Record<(typeof RENDERERS)[number], string>;
  for (const framework of ['react', 'vue'] as const) {
    const made = await generated(schema, framework);
    drawn[framework] = renderGenerated(framework, made.code, model, made.artifact.actions.map(action => action.name));
  }
  return drawn;
}

describe('every history line is on both pages that print the log', () => {
  it('the fixtures are valid objects', async () => {
    for (const file of fs.readdirSync(FIXTURES)) {
      const result = await validate({ yaml: fs.readFileSync(path.join(FIXTURES, file), 'utf8') });
      expect(result.errors, file).toEqual([]);
    }
  });

  it('the timeline and the detail page show the same four lines, each with its reason, in HTML, React and Vue', async () => {
    const timeline = await pages('ServiceCall', 'timeline', 'sc_1'), detail = await pages('ServiceCall', 'detail', 'sc_1');
    for (const renderer of RENDERERS) {
      for (const [name, page] of [['timeline', timeline], ['detail', detail]] as const) {
        const body = words(documentOf(page[renderer]).body.textContent);
        const at = LINES.map(line => body.indexOf(line));
        expect(at.every(index => index >= 0), `${renderer} ${name}: ${at.join()}`).toBe(true);
        for (const reason of ['Reported by the tenant', 'Worked out from the meter reading', 'No time was written down', 'Thursday morning']) expect(body, `${renderer} ${name}`).toContain(reason);
        // Both print the time a line gives under `timestamp`.
        expect(body, `${renderer} ${name}`).toContain('Nov 2, 2026, 8:00 AM UTC');
      }
      const rail = documentOf(timeline[renderer]);
      const times = [...rail.querySelectorAll('[data-oods-collection="events"] time')].map(time => [words(time.textContent), time.getAttribute('datetime')]);
      expect(times, renderer).toEqual([['Nov 2, 2026, 8:00 AM UTC', '2026-11-02T08:00:00Z'], ['Unknown time', null], ['Unknown time', null], ['Nov 4, 2026, 8:00 AM UTC', '2026-11-04T08:00:00Z']]);
    }
  });

  it('a line that Auditable\'s own names describe is dated and named on the audit timeline', () => {
    const auditLog = [{ from_state: 'draft', to_state: 'active', transitioned_at: '2026-09-05T12:00:00Z', actor_id: 'usr_1', reason: 'Checked by Ada' }];
    const props = JSON.stringify({ auditLog });
    const drawn = {
      html: String(componentRenderers.AuditTimeline!({ id: 'audit', component: 'AuditTimeline', props: { auditLog } } as never, '')),
      react: renderGenerated('react', `import { AuditTimeline } from '@oods/components-react';\nexport const GeneratedUI = () => <AuditTimeline {...${props}} />;`, {}),
      vue: renderGenerated('vue', `<script setup lang="ts">\nimport { AuditTimeline } from '@oods/components-vue';\nconst given = ${props};\n</script>\n<template><AuditTimeline v-bind="given" /></template>`, {}),
    };
    for (const renderer of RENDERERS) {
      const page = documentOf(drawn[renderer]);
      expect(words(page.body.textContent), renderer).toContain('Draft → Active');
      expect(page.querySelector('time')?.getAttribute('datetime'), renderer).toBe('2026-09-05T12:00:00Z');
    }
  });

  it('a line with an empty title is named by what else it says, on the detail page as on the timeline', () => {
    const history = [{ title: '', event: 'part_arrived', at: '2026-11-02T08:00:00Z' }, { title: '', to: 'on_hold', reason: 'Waiting for the tenant', at: '2026-11-03T08:00:00Z' }];
    const props = JSON.stringify({ history });
    const drawn = {
      html: String(componentRenderers.StatusTimeline!({ id: 'log', component: 'StatusTimeline', props: { history } } as never, '')),
      // React drew both with no name at all.
      react: renderGenerated('react', `import { StatusTimeline } from '@oods/components-react';\nexport const GeneratedUI = () => <StatusTimeline {...${props}} />;`, {}),
      vue: renderGenerated('vue', `<script setup lang="ts">\nimport { StatusTimeline } from '@oods/components-vue';\nconst given = ${props};\n</script>\n<template><StatusTimeline v-bind="given" /></template>`, {}),
    };
    for (const renderer of RENDERERS) {
      const body = words(documentOf(drawn[renderer]).body.textContent);
      for (const name of ['Part Arrived', 'On hold']) expect(body, `${renderer} ${name}`).toContain(name);
    }
    expect(recordCollectionEvents({ state_history: history }).map(event => event.title)).toEqual(['Part Arrived', 'On hold']);
  });
});

describe('a generated app\'s store keeps every line a record holds', () => {
  it('through an edit, a declared action and a cancellation, each adding its own line', () => {
    const out = runGeneratedStore(stores.ServiceCall!, `
const s = store.createStore({ latency: 0, now: () => '2026-11-20T10:00:00.000Z' });
const lines = (record) => record.state_history.map((line) => line.title ?? line.event);
const before = structuredClone(s.get('sc_1').state_history);
const out = { before };
out.edited = s.update({ ...s.get('sc_1'), name: 'Boiler at Harbour Street, second floor' }).state_history;
out.held = lines(s.transition('sc_1', 'hold'));
out.cancelled = lines(s.cancel('sc_1', 'The tenant fixed it', 'customer_request', false));
out.events = store.collectionEvents(s.get('sc_1')).map((event) => [event.title, event.at]);
process.stdout.write(JSON.stringify(out));`) as Row;
    // The lines are kept as they were written, the team's own context among them.
    expect(out.edited.slice(0, 4)).toEqual(out.before);
    expect(out.before[0].transition_metadata).toEqual({ source: 'QUIETSOURCE' });
    expect(out.edited[4]).toMatchObject({ title: 'Updated', at: '2026-11-20T10:00:00.000Z' });
    const kept = ['Logged', 'Reason added later', 'Part ordered', 'visit_booked', 'Updated'];
    expect(out.held).toEqual([...kept, 'Waiting']);
    expect(out.cancelled).toEqual([...kept, 'Waiting', 'Cancelled']);
    // The app's timeline shows them all, the undated ones where they were written.
    expect(out.events).toEqual([['Logged', '2026-11-02T08:00:00Z'], ['Reason added later', ''], ['Part ordered', ''], ['Visit Booked', '2026-11-04T08:00:00Z'],
      ['Updated', '2026-11-20T10:00:00.000Z'], ['Waiting', '2026-11-20T10:00:00.000Z'], ['Cancelled', '2026-11-20T10:00:00.000Z'],
      ['Cancellation requested', '2026-11-20T10:00:00.000Z']]);
  });
});

describe('a page is not sent what no page shows', () => {
  it('in an HTML document, a preview\'s model or a standalone app, for a line\'s own context and for a forgotten note', async () => {
    for (const object of ['ServiceCall', 'HouseholdNote']) {
      for (const context of ['list', 'detail', 'card', 'timeline', 'inline']) {
        const schema = schemas[`${object} ${context}`]!, where = `${object} ${context}`;
        const html = (await generated(schema, 'html')).code;
        expect(html, `${where} html`).not.toMatch(QUIET);
        expect(html, `${where} html`).not.toMatch(HIDDEN);
        const model = JSON.stringify(seedPreviewModel({ schema, context, object, workflowSchema: seeds[object]! }));
        expect(model, `${where} preview`).not.toMatch(QUIET);
        expect(model, `${where} preview`).not.toMatch(HIDDEN);
        for (const framework of ['react', 'vue']) {
          const app = await generated(schema, framework, { output: 'application' });
          for (const file of app.artifact.files) { expect(file.contents, `${where} ${framework} ${file.path}`).not.toMatch(QUIET); expect(file.contents, `${where} ${framework} ${file.path}`).not.toMatch(HIDDEN); }
        }
      }
    }
    // The records hold it, so the pages above left it out: they were not drawn from records without it.
    const samples = JSON.stringify([workflowSampleRecords(seeds.ServiceCall!), workflowSampleRecords(seeds.HouseholdNote!)]);
    for (const word of ['QUIETSOURCE', 'QUIETNOTE', 'QUIETACTOR', 'HIDDENWORDS', 'HIDDENSOURCE', 'HIDDENSTATEMENT', 'HIDDENLEAVES']) expect(samples).toContain(word);
  });

  it('a kept note is still sent whole, on the Active tab and the Archived one', async () => {
    const html = (await generated(schemas['HouseholdNote list']!, 'html')).code;
    const rows = [...documentOf(html).querySelectorAll<HTMLElement>('[data-oods-collection="rows"] [data-oods-row]')].map(row => JSON.parse(row.dataset.oodsRow!) as Row);
    const of = (id: string) => rows.filter(row => row.householdNoteId === id);
    expect(of('hn_1')[0]).toMatchObject({ noteText: 'Prefers the heating at nineteen degrees', theirSide: 'That is right in winter', removingLeaves: 'The thermostat keeps its schedule' });
    for (const id of ['hn_2', 'hn_3']) {
      expect(of(id).length, id).toBeGreaterThan(0);
      for (const row of of(id)) { expect(row.name).toMatch(/note about Ada$/); for (const field of ['noteText', 'whereFrom', 'theirSide', 'removingLeaves']) expect(row, id).not.toHaveProperty(field); }
    }
  });

  it('an app that lists other objects\' records copies neither', async () => {
    const app = await generated(await composed('User', 'workflow'), 'react');
    const copies = app.artifact.files.find(file => file.path === 'src/related-data.ts')!.contents;
    expect(copies).toContain('Memory about Ruth Adeyemi, Sep 28, 2026, 9:15 PM UTC');
    expect(copies).toContain('Ruth Adeyemi wants an email to the finance inbox after each resend, not to her.');
    expect(copies).not.toMatch(HIDDEN);
    expect(copies).not.toMatch(QUIET);
  });

  it('and no list\'s search finds a record by it, alike in HTML and in the generated app', async () => {
    const searches: Record<string, Record<string, string[]>> = {
      ServiceCall: { 'meter reading': ['sc_1'], 'reported by': ['sc_1', 'sc_2'], quietsource: [], quietnote: [], quietactor: [], transition_metadata: [] },
      HouseholdNote: { 'nineteen degrees': ['hn_1'], 'ada berg': ['hn_1', 'hn_2'], hiddenwords: [], hiddenstatement: [], hiddensource: [], hiddenleaves: [] },
    };
    for (const [object, expected] of Object.entries(searches)) {
      const found = runGeneratedStore(stores[object]!, `
const s = store.createStore({ latency: 0 });
process.stdout.write(JSON.stringify(Object.fromEntries(${JSON.stringify(Object.keys(expected))}.map((search) => [search, s.list({ search, pageSize: 100 }).records.map((record) => record[store.idField]).sort()]))));`);
      expect(found, object).toEqual(expected);
      const html = (await generated(schemas[`${object} list`]!, 'html')).code;
      for (const [search, ids] of Object.entries(expected)) {
        const dom = new JSDOM(html, { runScripts: 'dangerously' });
        const input = dom.window.document.querySelector<HTMLInputElement>('[data-oods-control="search"] input')!;
        input.value = search;
        input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
        const shown = [...dom.window.document.querySelectorAll<HTMLElement>('[data-oods-collection="rows"] [data-oods-row]')].filter(row => !row.hidden && !row.closest('[role="tabpanel"][hidden], [data-oods-view-state][hidden]'))
          .map(row => String((JSON.parse(row.dataset.oodsRow!) as Row)[object === 'ServiceCall' ? 'serviceCallId' : 'householdNoteId'])).sort();
        dom.window.close();
        expect(shown, `${object} html "${search}"`).toEqual(ids);
      }
    }
  });
});

describe('Stateful\'s text says what the pages read and send (next step 1969)', () => {
  const description = () => String(loadTrait('lifecycle/Stateful').schema.state_history!.description);
  /** The keys the entry list names, in order. */
  const named = () => [...description().split('Entry structure:')[1]!.split('\n\n')[0]!.matchAll(/- (\w+):/g)].map(match => match[1]!);

  it('names each part of a line, and every one is printed but transition_metadata; a key of the team\'s own is neither printed nor sent', async () => {
    expect(named()).toEqual(['title', 'from', 'to', 'at', 'actor_id', 'reason', 'transition_metadata']);
    const line: Row = { title: 'Word one', from: 'waiting', to: 'closed', at: '2026-11-05T08:00:00Z', actor_id: 'word-two', reason: 'Word three', transition_metadata: { source: 'Word four' }, ticket_url: 'Word five' };
    const printed: Record<string, string> = { title: 'Word one', from: 'Waiting', to: 'Closed', at: 'Nov 5, 2026, 8:00 AM UTC', actor_id: 'word-two', reason: 'Word three' };
    const page = words(documentOf(String(componentRenderers.StatusTimeline!({ id: 'log', component: 'StatusTimeline', props: { history: [line] } } as never, ''))).body.textContent);
    for (const key of named()) {
      if (key === 'transition_metadata') continue;
      expect(page, key).toContain(printed[key]);
      // A page may be sent every part the list names but that one, so a list's search finds a record by each.
      expect(historyLineForPages(line), key).toHaveProperty(key);
    }
    for (const [key, word] of [['transition_metadata', 'Word four'], ['ticket_url', 'Word five']] as const) {
      expect(page, key).not.toContain(word);
      expect(historyLineForPages(line), key).not.toHaveProperty(key);
      expect(recordMatchesSearch(historyLineForPages(line), word), key).toBe(false);
    }
    // The names it says other logs use: each is printed where the line has no name of Stateful's own for that part, and sent.
    const log = (entry: Row) => words(documentOf(String(componentRenderers.StatusTimeline!({ id: 'log', component: 'StatusTimeline', props: { history: [entry] } } as never, ''))).body.textContent);
    const said = /such as (label, detail, message or actor)\./.exec(words(description()))![1]!.split(/, | or /);
    expect(said).toEqual(['label', 'detail', 'message', 'actor']);
    for (const key of said) {
      const other = { at: '2026-11-05T08:00:00Z', [key]: 'Word six' };
      expect(log(other), key).toContain('Word six');
      expect(historyLineForPages(other), key).toEqual(other);
    }
  });

  it('no longer says that the metadata is rendered, and the public guide carries the same words', () => {
    expect(description()).not.toMatch(/transition metadata\.\s+Rendered by/);
    const paragraph = words(description().split('\n\n').find(part => part.trim().startsWith('Pages also read the names other logs use')));
    expect(paragraph).toMatch(/keep nothing private there\./);
    // The trait's text is in every reply that carries the field, so it points to the guide for how to say whose reason it is.
    const guide = words(fs.readFileSync(path.join(ROOT, 'packages/foundry/OBJECTS-AND-TRAITS.md'), 'utf8').replaceAll('`', ''));
    const sentences = paragraph.replace(' (OBJECTS-AND-TRAITS.md says how)', '').split(/(?<=\.) (?=[A-Z])/);
    expect(sentences).toHaveLength(3);
    for (const sentence of sentences) expect(guide, sentence).toContain(sentence);
  });
});
