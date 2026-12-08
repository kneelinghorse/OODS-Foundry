/**
 * s259-m01: a screen keeps the kind of record it shows (a consumer's request for a derived view, next steps 1917 and 1903).
 *
 * design_compose names the object it composed in the description's top-level `object`, and code_generate holds a screen
 * that keeps it to that object's record rules after its title, layout or bindings change (settled 1.1 to 1.5). A name no
 * registered object has is refused with OODS-V224 (settled 1.4). The consumer's cases run in HTML, React and Vue on a view
 * derived from the core Memory and from a team's imported memories (settled 1.10).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { handle as compose } from '../../src/tools/design.compose.js';
import { handle as generate } from '../../src/tools/code.generate.js';
import { handle as saveSchema } from '../../src/tools/schema/save.js';
import { handle as readSchema } from '../../src/tools/schema.read.js';
import { handle as pipeline } from '../../src/tools/pipeline.js';
import { handle as validate } from '../../src/tools/repl.validate.js';
import { handle as importObjects } from '../../src/tools/object.import.js';
import { reloadDefinitions } from '../../src/tools/object.register.js';
import { resolveSchemaRef } from '../../src/tools/schema-ref.js';
import { seedSchema } from '../../src/compose/workflow-assembler.js';
import { placeRememberedFacts } from '../../src/compose/remembered-facts.js';
import { renderRecordBody } from '../../src/render/record-renderer.js';
import { renderSeed } from '../../src/codegen/render-seed.js';
import { compositionObject, screenTitle } from '../../src/codegen/screen-shell.js';
import { schemaNodes } from '../../src/codegen/preview-model.js';
import { clearObjectCache, listObjects, loadObject } from '../../src/objects/object-loader.js';
import { clearTraitCache } from '../../src/objects/trait-loader.js';
import { composeObject } from '../../src/objects/trait-composer.js';
import type { UiSchema } from '../../src/schemas/generated.js';
import { renderGeneratedModels } from '../product-reality/render-generated.js';

const FRAMEWORKS = ['html', 'react', 'vue'] as const;
const RUNTIME = ['react', 'vue'] as const;
type Framework = (typeof FRAMEWORKS)[number];
const generateOf = (schema: UiSchema, framework: Framework = 'react') =>
  generate({ schema, framework, profile: 'build', options: { typescript: true, styling: 'tokens' } });
async function composed(object: string, context: string, extra: Record<string, unknown> = {}) {
  const result = await compose({ object, context, ...extra, options: { transient: true } } as never);
  expect(result.status, JSON.stringify(result.errors)).toBe('ok');
  return result.schema;
}

/**
 * A view an author derives from a composed detail: its own title, root id and layout, the composed page's record title
 * kept, and the words bound directly. It keeps the composed field definitions, and, when asked, loses the lifecycle
 * field's semantic type, as a hand-edited copy can (settled 1.5).
 */
function derive(source: UiSchema, words: string, options: { keepObject: boolean; dropStatusType?: string }): UiSchema {
  const objectSchema = structuredClone(source.objectSchema ?? {});
  if (options.dropStatusType) delete objectSchema[options.dropStatusType]!.semanticType;
  const header = schemaNodes(source).find(node => node.component === 'DetailHeader');
  expect(header, 'the composed detail names its record').toBeDefined();
  return {
    version: source.version,
    ...(options.keepObject ? { object: source.object } : {}),
    screens: [{ id: 'what-we-remember', component: 'Stack', meta: { label: 'What we remember about you' }, children: [
      { ...structuredClone(header!), id: 'remembered-name' },
      { id: 'remembered-words', component: 'Text', props: { field: words } },
    ] }],
    objectSchema,
  } as UiSchema;
}

/** Each framework's page for each record: HTML through the record renderer on the rules code_generate applies. */
async function pages(schema: UiSchema, object: string, models: Array<Record<string, unknown>>): Promise<Record<Framework, string[]>> {
  const out = {} as Record<Framework, string[]>;
  const applied = structuredClone(schema);
  placeRememberedFacts(applied, composeObject(loadObject(object)));
  const html = await generateOf(schema, 'html');
  expect(html.status, JSON.stringify(html.errors)).toBe('ok');
  out.html = models.map(sampleModel => renderRecordBody(applied, { objectName: object, sampleModel } as never));
  for (const framework of RUNTIME) {
    const generated = await generateOf(schema, framework);
    expect(generated.status, JSON.stringify(generated.errors)).toBe('ok');
    out[framework] = renderGeneratedModels(framework, generated.code, models);
  }
  return out;
}

const WORDS = 'She takes her coffee black and asked us to remember it';

describe('design_compose names the object it composed (settled 1.1, 1.2)', () => {
  it('a 0.22.0 description without the reference still validates, and one with it validates too', async () => {
    const schema = await composed('Memory', 'detail');
    expect(schema.object).toBe('Memory');
    const old = structuredClone(schema);
    delete old.object;
    expect((await validate({ mode: 'full', schema: old } as never)).status).toBe('ok');
    expect((await validate({ mode: 'full', schema } as never)).status).toBe('ok');
  });

  it('every composition that loaded an object carries it, and one with no object carries none', async () => {
    for (const [object, context, layout] of [
      ['Memory', 'detail'], ['Approval', 'form'], ['Subscription', 'list'], ['Task', 'timeline'], ['Grant', 'card'], ['Agent', 'inline'],
      ['Subscription', 'detail', 'dashboard'], ['Approval', 'timeline', 'list'],
    ] as Array<[string, string, string?]>) {
      expect((await composed(object, context, layout ? { layout } : {})).object, `${object}/${context}/${layout ?? ''}`).toBe(object);
    }
    const generic = await compose({ intent: 'a dashboard of weekly revenue and open orders', layout: 'dashboard', options: { transient: true } } as never);
    expect(generic.status).toBe('ok');
    expect(generic.schema).not.toHaveProperty('object');
  });

  it('a workflow names its object only through workflow.object', async () => {
    const workflow = await composed('Subscription', 'workflow');
    expect(workflow.workflow?.object).toBe('Subscription');
    expect(workflow).not.toHaveProperty('object');
    // The seed a list-only object's HTML and previews read is a list with a workflow descriptor, and names it the same way.
    const seed = await seedSchema({ object: 'Memory' }, compose);
    expect(seed?.workflow?.object).toBe('Memory');
    expect(seed).not.toHaveProperty('object');
  });
});

describe('a derived view keeps its object\'s record rules (settled 1.3, 1.5)', () => {
  it('a retitled and re-bound Memory detail that keeps object hides a removed memory\'s words in HTML, React and Vue', async () => {
    const source = await composed('Memory', 'detail');
    const derived = derive(source, 'words', { keepObject: true });
    expect(compositionObject(derived, true)).toBe('Memory');
    const records = [{ name: 'Memory about Ruth Adeyemi', status: 'removed', words: WORDS }, { name: 'Memory about Ruth Adeyemi', status: 'active', words: WORDS }];
    const found = await pages(derived, 'Memory', records);
    for (const framework of FRAMEWORKS) {
      expect(found[framework][0], framework).not.toContain(WORDS);
      expect(found[framework][1], framework).toContain(WORDS);
    }
    // Without the reference the same view names no object, so it generates as 0.22.0 did: the words are not governed.
    const unnamed = derive(source, 'words', { keepObject: false });
    expect(compositionObject(unnamed, true)).toBeUndefined();
    for (const framework of RUNTIME) {
      const generated = await generateOf(unnamed, framework);
      expect(generated.status, JSON.stringify(generated.errors)).toBe('ok');
      expect(renderGeneratedModels(framework, generated.code, records)[0], framework).toContain(WORDS);
    }
  });

  it('a retitled Approval form that drops a fact is refused with OODS-V221, and without object generates as today', async () => {
    const schema = await composed('Approval', 'form');
    for (const node of schemaNodes(schema)) node.children = node.children?.filter(child => child.props?.field !== 'shown');
    schema.screens[0]!.id = 'our-approval-answer';
    schema.screens[0]!.meta = { label: 'Answer this request' };
    for (const framework of FRAMEWORKS) {
      const out = await generateOf(schema, framework);
      expect(out.status, framework).toBe('error');
      expect(out.errors?.[0], framework).toMatchObject({ code: 'OODS-V221', message: expect.stringMatching(/without showing exactly what was shown/) });
    }
    delete schema.object;
    for (const framework of FRAMEWORKS) expect((await generateOf(schema, framework)).status, framework).toBe('ok');
  });
});

describe('the consumer\'s cases: the record name stays, and the words show only for a kept memory (settled 1.10)', () => {
  const name = 'Memory about Ruth Adeyemi, Oct 6, 2026, 9:00 AM UTC';
  it('the core Memory, in HTML, React and Vue', async () => {
    const derived = derive(await composed('Memory', 'detail'), 'words', { keepObject: true, dropStatusType: 'status' });
    const records = [
      { name, status: 'active', words: WORDS },
      { name, status: 'active', words: WORDS, removedAt: null },
      { name, status: 'removed', words: WORDS },
      { name, status: 'active', words: WORDS, removedAt: '2026-11-28T03:00:00Z' },
    ];
    const found = await pages(derived, 'Memory', records);
    for (const framework of FRAMEWORKS) {
      const held = await generateOf(derived, framework);
      expect(held.validationReceipt.recordRules).toEqual({
        object: 'Memory', matchedBy: 'object', rules: ['memory-words'],
        note: "Found Memory through object: a memory's words (words) are hidden when its status is removed or removed_at is set.",
      });
      const unnamed = await generateOf(derive(await composed('Memory', 'detail'), 'words', { keepObject: false }), framework);
      expect(unnamed.validationReceipt.recordRules).toEqual({
        object: null, rules: [],
        note: 'No record rules: no registered object was found through object, workflow.object or a screen id and label.',
      });
      const [absent, nullTime, removed, timed] = found[framework];
      for (const page of found[framework]) expect(page, framework).toContain(name);
      expect(absent, `${framework}: active, no removal time`).toContain(WORDS);
      expect(nullTime, `${framework}: active, null removal time`).toContain(WORDS);
      expect(removed, `${framework}: removed`).not.toContain(WORDS);
      expect(timed, `${framework}: active with a removal time`).not.toContain(WORDS);
    }
  });

  describe('a team\'s imported memories (accepted as Memories, status bound to state, words to content)', () => {
    let work: string;
    const keys = ['OODS_OBJECTS_DIR', 'OODS_TRAITS_DIR', 'OODS_FOUNDRY_HOME', 'MCP_SCHEMA_STORE_ROOT'] as const;
    beforeAll(async () => {
      work = fs.mkdtempSync(path.join(os.tmpdir(), 's259-memories-'));
      for (const key of keys) vi.stubEnv(key, path.join(work, key));
      fs.mkdirSync(path.join(work, 'OODS_OBJECTS_DIR'), { recursive: true });
      reloadDefinitions();
      const sources = JSON.parse(fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures/importer/remembered-sources.s255.json'), 'utf8'));
      const staged = await importObjects({ action: 'draft', source: { name: sources.sources.postgres.name, content: sources.sources.postgres.content } } as never) as any;
      const drafts = JSON.parse(fs.readFileSync(path.join(staged.directory, 'import.json'), 'utf8')).drafts as Array<{ name: string; proposals: Array<{ id: string; valid: boolean; trait: { name: string } }> }>;
      const chosen = ['Remembered', 'Stateful', 'Timestampable'];
      const objects = drafts.map(item => ({ name: item.name, proposals: item.proposals.filter(p => p.valid && chosen.includes(p.trait.name)).map(p => p.id) }));
      await importObjects({ action: 'apply', importId: staged.importId, objects, overwrite: true, confirmShipped: objects.map(item => item.name) } as never);
    }, 120_000);
    afterAll(() => {
      vi.unstubAllEnvs();
      reloadDefinitions();
      fs.rmSync(work, { recursive: true, force: true });
    });

    it('binds what the cases read', () => {
      const memories = loadObject('Memories');
      const remembered = memories.traits.find(trait => trait.name.endsWith('Remembered'))!;
      const stateful = memories.traits.find(trait => trait.name.endsWith('Stateful'))!;
      expect(remembered.fieldBindings?.words).toBe('content');
      expect(stateful.fieldBindings?.status).toBe('state');
      expect(stateful.parameters?.states).toContain('forgotten');
    });

    it('in HTML, React and Vue, with the view\'s copy of state stripped of its semantic type', async () => {
      const derived = derive(await composed('Memories', 'detail'), 'content', { keepObject: true, dropStatusType: 'state' });
      expect(derived.objectSchema?.state?.semanticType).toBeUndefined();
      // The page names an imported memory by the person it is about (its title reads user_id's label).
      const [userId, person] = Object.entries(derived.objectSchema!.user_id!.referenceLabels ?? {})[0] ?? [];
      expect(person).toBeTruthy();
      const id = '7d0c4b6e-6a4c-4f7e-9f0e-3b1d2c5a8e90';
      const records = [
        { id, userId, state: 'active', content: WORDS },
        { id, userId, state: 'active', content: WORDS, forgottenAt: null },
        { id, userId, state: 'forgotten', content: WORDS },
        { id, userId, state: 'active', content: WORDS, forgottenAt: '2026-11-28T03:00:00Z' },
      ];
      const found = await pages(derived, 'Memories', records);
      for (const framework of FRAMEWORKS) {
        const [absent, nullTime, forgotten, timed] = found[framework];
        for (const page of found[framework]) expect(page, framework).toContain(person!);
        expect(absent, `${framework}: active`).toContain(WORDS);
        expect(nullTime, `${framework}: active, null forgotten_at`).toContain(WORDS);
        expect(forgotten, `${framework}: forgotten`).not.toContain(WORDS);
        expect(timed, `${framework}: active with forgotten_at set`).not.toContain(WORDS);
      }
    });

    it('names the imported memory rule and removal field only when its description keeps the object', async () => {
      const source = await composed('Memories', 'detail');
      for (const framework of FRAMEWORKS) {
        const bound = await generateOf(derive(source, 'content', { keepObject: true }), framework);
        expect(bound.status).toBe('ok');
        expect(bound.validationReceipt.recordRules).toEqual({
          object: 'Memories', matchedBy: 'object', rules: ['memory-words'],
          note: "Found Memories through object: a memory's words (content) are hidden when its state is forgotten or forgotten_at is set.",
        });
        const unbound = await generateOf(derive(source, 'content', { keepObject: false }), framework);
        expect(unbound.status).toBe('ok');
        expect(unbound.validationReceipt.recordRules).toMatchObject({ object: null, rules: [] });
        expect(unbound.validationReceipt.recordRules).not.toHaveProperty('matchedBy');
      }
    });
  });
});

describe('a view that claims an object Foundry cannot find is told so (settled 1.4)', () => {
  it('refuses an unregistered object with OODS-V224, naming the near match and the names it holds', async () => {
    const schema = await composed('Memory', 'detail');
    schema.object = 'Memroy';
    for (const framework of FRAMEWORKS) {
      const out = await generateOf(schema, framework);
      expect(out.status, framework).toBe('error');
      expect(out.errors, framework).toEqual([{ code: 'OODS-V224', message: expect.stringContaining('Object "Memroy" not found. Did you mean "Memory"? Available: ') }]);
      expect(out.errors?.[0]?.message).toContain('Use one of these names; they are case-sensitive.');
      expect(out.artifact).toBeUndefined();
    }
    // No title match stands in for an unregistered claim, though the screen's id and label are compose's own.
    expect(compositionObject(schema, true)).toBeUndefined();
  });

  it('a registered object that does not load keeps its own cause (OODS-V215)', async () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 's259-unloadable-'));
    try {
      vi.stubEnv('OODS_OBJECTS_DIR', folder);
      vi.stubEnv('OODS_TRAITS_DIR', path.join(folder, 'traits'));
      fs.copyFileSync(new URL('../fixtures/team-definitions/problems/Pallet.object.yaml', import.meta.url), path.join(folder, 'Pallet.object.yaml'));
      clearObjectCache(); clearTraitCache();
      expect(listObjects()).toContain('Pallet');
      const schema = { version: '2026.02', object: 'Pallet', screens: [{ id: 'pallet', component: 'Stack', children: [{ id: 'pallet-name', component: 'Text', props: { field: 'name' } }] }], objectSchema: { name: { type: 'string', required: false } } } as UiSchema;
      const out = await generateOf(schema);
      expect(out.status).toBe('error');
      expect(out.errors?.[0]).toMatchObject({ code: 'OODS-V215', message: expect.stringMatching(/^Failed to load object "Pallet": Required trait "Trackable" is unavailable/) });
    } finally {
      vi.unstubAllEnvs(); clearObjectCache(); clearTraitCache();
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });

  it('a workflow naming an unknown object, and an ordinary screen with no object, generate as before', async () => {
    const workflow = await composed('Article', 'workflow');
    workflow.workflow!.object = 'UnregisteredTeamObject';
    const flow = await generateOf(workflow);
    expect(flow.status, JSON.stringify(flow.errors)).toBe('ok');
    const ordinary = { version: '2026.02', screens: [{ id: 'welcome', component: 'Stack', meta: { label: 'Welcome' }, children: [{ id: 'hello', component: 'Text', props: { content: 'Hello' } }] }] } as UiSchema;
    for (const framework of FRAMEWORKS) expect((await generateOf(ordinary, framework)).status, framework).toBe('ok');
  });
});

describe('the supported path keeps the reference (settled 1.7, 1.8)', () => {
  let store: string;
  beforeAll(() => { store = fs.mkdtempSync(path.join(os.tmpdir(), 's259-store-')); vi.stubEnv('MCP_SCHEMA_STORE_ROOT', store); });
  afterAll(() => { vi.unstubAllEnvs(); fs.rmSync(store, { recursive: true, force: true }); });

  it('through a saved reference, schema_store and schema_read, and pipeline', async () => {
    const result = await compose({ object: 'Memory', context: 'detail' } as never);
    expect(result.status).toBe('ok');
    const resolved = resolveSchemaRef(result.schemaRef!);
    expect(resolved.ok && resolved.schema.object).toBe('Memory');
    expect((await generate({ schemaRef: result.schemaRef, framework: 'react', profile: 'build', options: { typescript: true, styling: 'tokens' } } as never)).status).toBe('ok');

    const saved = await saveSchema({ name: 's259-memory-detail', schemaRef: result.schemaRef! } as never);
    // The record names the composed object rather than a guess from its fields' semantic types.
    expect(saved.object).toBe('Memory');
    const loaded = await readSchema({ action: 'load', name: 's259-memory-detail' }) as { schemaRef: string; object?: string };
    expect(loaded.object).toBe('Memory');
    const again = resolveSchemaRef(loaded.schemaRef);
    expect(again.ok).toBe(true);
    const reloaded = (again as { schema: UiSchema }).schema;
    expect(reloaded.object).toBe('Memory');
    // An author edits the loaded description and passes it inline: it keeps its object, so the words rule holds.
    const edited = derive(reloaded, 'words', { keepObject: true });
    const out = await generateOf(edited);
    expect(out.status, JSON.stringify(out.errors)).toBe('ok');
    expect(renderGeneratedModels('react', out.code, [{ name: 'Memory about Ruth', status: 'removed', words: WORDS }])[0]).not.toContain(WORDS);

    const piped = await pipeline({ object: 'Memory', context: 'detail', framework: 'react', options: { skipValidation: true } } as never) as { schemaRef?: string; error?: unknown };
    expect(piped.error).toBeUndefined();
    const pipedSchema = resolveSchemaRef(piped.schemaRef!);
    expect(pipedSchema.ok && pipedSchema.schema.object).toBe('Memory');
  });
});

describe('Foundry\'s own inline apps find their objects (settled 1.9, next step 1903)', () => {
  it('every shipped object that composes inline finds its object, its title and the record its card shows', async () => {
    const checked: string[] = [];
    for (const object of listObjects()) {
      const inline = await compose({ object, context: 'inline', options: { transient: true } } as never);
      if (inline.status !== 'ok') continue;
      expect(compositionObject(inline.schema), object).toBe(object);
      const seed = await renderSeed(inline.schema);
      expect(seed.title, object).toBe(`${object} inline`);
      const card = await compose({ object, context: 'card', options: { transient: true } } as never);
      if (card.status === 'ok') expect(seed.record, object).toEqual((await renderSeed(card.schema)).record);
      checked.push(object);
    }
    expect(checked.length).toBeGreaterThan(20);
  }, 120_000);

  it('a retitled screen keeps its author\'s title as its page title', async () => {
    const schema = await composed('Memory', 'detail');
    expect((await renderSeed(schema)).title).toBe('Memory detail');
    schema.screens[0]!.meta = { ...schema.screens[0]!.meta, label: 'What we remember about you' };
    expect(screenTitle('Memory', 'detail')).toBe('Memory');
    expect((await renderSeed(schema)).title).toBe('What we remember about you');
  });
});
