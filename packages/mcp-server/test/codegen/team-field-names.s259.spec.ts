import { vi } from 'vitest';

// Decision #1833: generation work has an explicit serial execution budget.
vi.setConfig({ testTimeout: 180_000 });

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { dump, load } from 'js-yaml';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { handle as compose } from '../../src/tools/design.compose.js';
import { handle as generate } from '../../src/tools/code.generate.js';
import { handle as validate } from '../../src/tools/object.validate.js';
import { clearObjectCache, listObjects, loadObject } from '../../src/objects/object-loader.js';
import { clearTraitCache, loadTrait } from '../../src/objects/trait-loader.js';
import { composeObject } from '../../src/objects/trait-composer.js';
import { archiveFieldOf, archivedAtFieldOf, boundField, historyFieldOf, lastEventAtFieldOf, lastEventFieldOf } from '../../src/objects/field-bindings.js';
import type { ObjectDefinition } from '../../src/objects/types.js';
import type { GeneratedArtifact } from '../../src/codegen/types.js';
import type { UiSchema } from '../../src/schemas/generated.js';
import { snakeToCamel } from '../../src/codegen/binding-utils.js';
import { typecheckWorkflow } from '../product-reality/workflow-typecheck.js';
import { renderGeneratedModels, runGeneratedApplication, runGeneratedStore } from '../product-reality/render-generated.js';

// Sprint 259 m02 (settled 2.1 to 2.9, next step 1913): Sprint 256 made the record rules read a team's bindings and left
// three names spelled literally. A team that keeps its archive flag, its history or its last event under its own names
// got an app that archived into is_archived, listed an archived record as live, wrote no history or last event on an
// edit, a declared action or a cancellation, offered its last event on the form as free text, and showed Archive and
// Cancel on an archived record. The fixture binds all five (test/fixtures/s259-names/Parcel.object.yaml), each field
// declared by type only; Subscription renamed the same way must behave exactly as the shipped Subscription.

const NOW = '2026-12-01T12:00:00.000Z';
const DEFAULT_NAMES = ['state_history', 'last_event', 'last_event_at', 'is_archived', 'archived_at'];
const FIXTURE = new URL('../fixtures/s259-names/Parcel.object.yaml', import.meta.url);

const roles = [
  { helper: archiveFieldOf, trait: 'Archivable', field: 'is_archived' },
  { helper: archivedAtFieldOf, trait: 'Archivable', field: 'archived_at' },
  { helper: historyFieldOf, trait: 'Stateful', field: 'state_history' },
  { helper: lastEventFieldOf, trait: 'Timestampable', field: 'last_event' },
  { helper: lastEventAtFieldOf, trait: 'Timestampable', field: 'last_event_at' },
] as const;

/** The composed fields with their semantic types, as a composition's objectSchema carries them. */
function semanticFields(definition: ObjectDefinition): Record<string, { semanticType?: string }> {
  const composed = composeObject(definition);
  return Object.fromEntries(Object.keys(composed.schema).map(name => [name, { semanticType: composed.semantics[name]?.semantic_type }]));
}

describe('the five role helpers read the field a team bound (settled 2.1)', () => {
  beforeAll(() => { clearTraitCache(); clearObjectCache(); });

  it('each helper is the bound field, else the trait\'s own name, for every registered object', () => {
    const objects = listObjects();
    expect(objects).toEqual(expect.arrayContaining(['Subscription', 'Transaction', 'Mission']));
    let composing = 0;
    for (const name of objects) {
      const definition = loadObject(name);
      const fields = semanticFields(definition);
      for (const role of roles) {
        if (boundField(definition, role.trait, role.field)) composing++;
        expect(role.helper(fields), `${name} ${role.field}`).toBe(boundField(definition, role.trait, role.field) ?? role.field);
      }
    }
    // Without objects that compose the three traits the comparison above could not tell a helper from its default.
    expect(composing).toBeGreaterThan(20);
  });

  it('the team fixture\'s helpers name its own fields', () => {
    const definition = load(fs.readFileSync(FIXTURE, 'utf8')) as ObjectDefinition;
    const fields = semanticFields(definition);
    expect(roles.map(role => role.helper(fields))).toEqual(['archived', 'archived_on', 'history', 'latest_event', 'latest_event_at']);
    for (const role of roles) expect(role.helper(fields)).toBe(boundField(definition, role.trait, role.field));
  });
});

type Framework = 'react' | 'vue';
interface Bar { actions: string[]; labels: Record<string, string> }

/** The action bar a rendered Detail screen offers: each button's action name and visible label (action-state.s221). */
function actionBar(html: string): Bar {
  const group = /data-oods-screen-actions="[^"]*"[^>]*>([\s\S]*?)<\/div>/.exec(html);
  const bar: Bar = { actions: [], labels: {} };
  if (!group) return bar;
  for (const match of group[1]!.matchAll(/<button\b[^>]*data-oods-action="([A-Za-z]+)"[^>]*>([\s\S]*?)<\/button>/g)) {
    bar.actions.push(match[1]!);
    bar.labels[match[1]!] = match[2]!.replace(/<[^>]+>/g, '').trim();
  }
  return bar;
}

/** Subscription with its history, last event and archive flag under a team's names (field-bindings.s256's renameFields, over three traits). */
const subscriptionBindings: Record<string, Record<string, string>> = {
  'lifecycle/Stateful': { state_history: 'history' },
  'lifecycle/Timestampable': { last_event: 'latest_event', last_event_at: 'latest_event_at' },
  'lifecycle/Archivable': { is_archived: 'archived', archived_at: 'archived_on' },
};
const renamed = Object.assign({}, ...Object.values(subscriptionBindings)) as Record<string, string>;
function renameFields(object: string, bindings: Record<string, Record<string, string>>): ObjectDefinition {
  let yaml = dump(loadObject(object));
  for (const [old, field] of Object.entries(renamed)) yaml = yaml.replaceAll(new RegExp(`\\b${old}\\b`, 'g'), field);
  const definition = load(yaml) as ObjectDefinition;
  for (const [trait, map] of Object.entries(bindings)) {
    definition.traits.find(ref => ref.name === trait)!.fieldBindings = map;
    for (const [old, field] of Object.entries(map)) definition.schema[field] ??= loadTrait(trait).schema[old]!;
  }
  return definition;
}

/** A store result with a team's names read back as the trait's own, at any depth: records' keys, or screen props' keys. */
const recordNamesBack = Object.fromEntries(Object.entries(renamed).map(([old, field]) => [field, old]));
const propNamesBack = Object.fromEntries(Object.entries(renamed).map(([old, field]) => [snakeToCamel(field), snakeToCamel(old)]));
function asTraitNames(value: unknown, back: Record<string, string>): unknown {
  if (Array.isArray(value)) return value.map(entry => asTraitNames(entry, back));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, entry]) => [back[key] ?? key, asTraitNames(entry, back)]));
  return value;
}

async function workflowOf(object: string, frameworks: readonly Framework[]) {
  const composed = await compose({ object, context: 'workflow', options: { transient: true } });
  expect(composed.status, `${object} workflow composes: ${JSON.stringify(composed.errors)}`).toBe('ok');
  const artifacts = {} as Record<Framework, GeneratedArtifact>;
  for (const framework of frameworks) {
    const generated = await generate({ schema: composed.schema, framework, profile: 'build', options: { typescript: true } });
    expect(generated.status, `${object} ${framework} generation: ${JSON.stringify(generated.errors)}`).toBe('ok');
    artifacts[framework] = generated.artifact!;
  }
  return { schema: composed.schema as UiSchema, artifacts };
}

/** One script, run on the shipped and the renamed Subscription's stores. Its own keys are none of the team's names. */
const DIFFERENTIAL = `
const attempt = (run) => { try { return run(); } catch (error) { return String(error.message); } };
const s = store.createStore({ latency: 0, now: () => ${JSON.stringify(NOW)} });
const id = 'sub_northwind_business';
const ids = (query) => s.list({ pageSize: 100, ...query }).records.map((r) => r[store.idField]);
const out = { liveRecords: s.list({ pageSize: 100 }).records };
out.archivedRecord = s.archive(id);
out.afterArchive = { liveIds: ids({}), archivedIds: ids({ archived: true }) };
out.archivedCancel = attempt(() => s.cancel(id, 'Requested by the customer', '', false));
out.archivedEvents = store.collectionEvents(s.get(id));
out.restoredRecord = s.restore(id);
out.afterRestore = { liveIds: ids({}), archivedIds: ids({ archived: true }) };
out.editedRecord = s.update({ ...s.get(id), plan_name: 'Business Plus' });
out.cancelledRecord = s.cancel(id, 'Requested by the customer', '', true);
out.events = store.collectionEvents(s.get(id));
out.lines = store.history(s.get(id));
out.props = store.screenProps(s.get(id));
process.stdout.write(JSON.stringify(out));`;

describe('a team\'s own names for the archive flag, the history and the last event (s259-m02)', () => {
  let home: string;
  const previous = { objects: process.env.OODS_OBJECTS_DIR, store: process.env.MCP_SCHEMA_STORE_ROOT };
  let parcel: Awaited<ReturnType<typeof workflowOf>>;
  let shippedRun: unknown;
  let renamedRun: unknown;

  beforeAll(async () => {
    clearTraitCache(); clearObjectCache();
    const shipped = await workflowOf('Subscription', ['react']);
    shippedRun = runGeneratedStore(shipped.artifacts.react.files, DIFFERENTIAL);
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'oods-s259-names-'));
    fs.mkdirSync(path.join(home, 'objects'));
    fs.copyFileSync(FIXTURE, path.join(home, 'objects', 'Parcel.object.yaml'));
    fs.writeFileSync(path.join(home, 'objects', 'Subscription.object.yaml'), dump(renameFields('Subscription', subscriptionBindings)));
    process.env.OODS_OBJECTS_DIR = path.join(home, 'objects');
    process.env.MCP_SCHEMA_STORE_ROOT = home;
    clearTraitCache(); clearObjectCache();
    parcel = await workflowOf('Parcel', ['react', 'vue']);
    renamedRun = runGeneratedStore((await workflowOf('Subscription', ['react'])).artifacts.react.files, DIFFERENTIAL);
  }, 600_000);

  afterAll(() => {
    for (const [key, value] of [['OODS_OBJECTS_DIR', previous.objects], ['MCP_SCHEMA_STORE_ROOT', previous.store]] as const) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
    clearTraitCache(); clearObjectCache();
    fs.rmSync(home, { recursive: true, force: true });
  });

  it('strictly builds the team\'s workflow in React and Vue', () => {
    for (const framework of ['react', 'vue'] as const) {
      const result = typecheckWorkflow(parcel.artifacts[framework]);
      expect(result.status, `${framework}: ${String(result.stdout)}${String(result.stderr)}`).toBe(0);
    }
  });

  it('archives, restores, lists and refuses to cancel by the bound flag, and writes the bound history and last event', () => {
    const out = runGeneratedStore(parcel.artifacts.react.files, `
const attempt = (run) => { try { return run(); } catch (error) { return String(error.message); } };
const s = store.createStore({ latency: 0, now: () => ${JSON.stringify(NOW)} });
const ids = (query) => s.list({ pageSize: 100, ...query }).records.map((r) => r.parcel_id);
const out = { live: ids({}), archivedTab: ids({ archived: true }) };
out.archived = s.archive('pc_2');
out.afterArchive = { live: ids({}), archivedTab: ids({ archived: true }) };
out.archivedCancel = attempt(() => s.cancel('pc_2', 'No longer needed', '', false));
out.restored = s.restore('pc_2');
out.afterRestore = { live: ids({}), archivedTab: ids({ archived: true }) };
out.edited = s.update({ ...s.get('pc_1'), name: 'Books for Ada Lovelace' });
out.held = s.transition('pc_2', 'hold');
out.cancelled = s.cancel('pc_2', 'No longer needed', '', false);
out.records = s.list({ pageSize: 100 }).records.concat(s.list({ pageSize: 100, archived: true }).records);
process.stdout.write(JSON.stringify(out));`) as Record<string, any>;

    // The archived sample is on the Archived tab, never among the live records; archiving and restoring move a record
    // between them and write the bound flag and time.
    expect(out.live).toEqual(['pc_1', 'pc_3', 'pc_2', 'pc_4']);
    expect(out.archivedTab).toEqual(['pc_5']);
    expect(out.archived).toMatchObject({ parcel_id: 'pc_2', archived: true, archived_on: NOW });
    expect(out.afterArchive).toEqual({ live: ['pc_1', 'pc_3', 'pc_4'], archivedTab: ['pc_2', 'pc_5'] });
    expect(out.archivedCancel).toBe('This record cannot be cancelled in its current state');
    expect(out.restored).toMatchObject({ parcel_id: 'pc_2', archived: false, archived_on: null });
    expect(out.afterRestore).toEqual({ live: ['pc_1', 'pc_3', 'pc_2', 'pc_4'], archivedTab: ['pc_5'] });

    // An edit, the declared action and a cancellation each write a line of the bound history and the bound last event.
    expect(out.edited).toMatchObject({ latest_event: 'updated', latest_event_at: NOW });
    expect(out.edited.history.at(-1)).toMatchObject({ title: 'Updated', from: null, to: 'booked', at: NOW, reason: 'Edited: Name' });
    expect(out.held).toMatchObject({ status: 'on_hold', latest_event: 'held', latest_event_at: NOW });
    expect(out.held.history.at(-1)).toMatchObject({ title: 'On hold', from: 'in_transit', to: 'on_hold', at: NOW });
    expect(out.cancelled).toMatchObject({ status: 'cancelled', latest_event: 'cancellation_requested', latest_event_at: NOW });
    expect(out.cancelled.history.map((line: { to: string }) => line.to)).toEqual(['in_transit', 'on_hold', 'cancelled']);
    expect(out.cancelled.history.at(-1)).toMatchObject({ from: 'on_hold', to: 'cancelled', at: NOW, reason: 'No longer needed' });

    // Never the trait's own names.
    for (const record of [out.archived, out.restored, out.edited, out.held, out.cancelled, ...out.records]) {
      for (const name of DEFAULT_NAMES) expect(record, `${record.parcel_id} keeps no ${name}`).not.toHaveProperty(name);
    }
  });

  for (const framework of ['react', 'vue'] as const) {
    it(`${framework}: the Detail screen hides Archive and Cancel on an archived record`, () => {
      const detail = `src/screens/Detail.${framework === 'react' ? 'tsx' : 'vue'}`;
      const artifact = parcel.artifacts[framework];
      const props = runGeneratedStore(artifact.files, `
const s = store.createStore({ latency: 0 });
const record = s.get('pc_2');
process.stdout.write(JSON.stringify({ ...store.screenProps(record), events: store.collectionEvents(record), uiState: 'success' }));`) as Record<string, unknown>;
      expect(props.archived).toBe(false);
      const [live, archived] = renderGeneratedModels(framework, artifact.files.find(file => file.path === detail)!.contents, [props, { ...props, archived: true }],
        artifact.actions.map(action => action.name), { entry: detail, files: artifact.files }).map(actionBar);
      expect(live!.actions).toEqual(expect.arrayContaining(['handleCancel', 'handleDelete', 'handleHold']));
      expect(live!.labels.handleDelete).toBe('Archive');
      expect(archived!.actions).not.toContain('handleDelete');
      expect(archived!.actions).not.toContain('handleCancel');
      expect(archived!.actions).not.toContain('handleHold');
      expect(archived!.actions).toContain('handleEdit');
    });
  }

  it('HTML\'s Archived tab lists the record its bound flag archives, and the timeline reads the bound history and archive time', async () => {
    const page = async (context: string) => {
      const composed = await compose({ object: 'Parcel', context, options: { transient: true } });
      expect(composed.status, `${context}: ${JSON.stringify(composed.errors)}`).toBe('ok');
      const generated = await generate({ schema: composed.schema, framework: 'html', profile: 'build', options: {} });
      expect(generated.status, `${context}: ${JSON.stringify(generated.errors)}`).toBe('ok');
      return String(generated.code);
    };
    const list = await page('list');
    const rows = [...list.matchAll(/data-oods-row="([^"]*)"[^>]*data-oods-node-id="[^"]*-archive-(\d)-row-\d+-success"/g)]
      .map(match => ({ tab: match[2] === '1' ? 'Archived' : 'Active', name: /&quot;name&quot;:&quot;([^&]*)&quot;/.exec(match[1]!)?.[1] }));
    expect(rows).toEqual([
      { tab: 'Active', name: 'Books for Ada' }, { tab: 'Active', name: 'Chairs for Chen' }, { tab: 'Active', name: 'Lamp for Bruno' },
      { tab: 'Active', name: 'Plates for Dana' }, { tab: 'Archived', name: 'Rug for Eli' },
    ]);
    // The timeline shows the shown record's own history (Chairs for Chen, held at the depot).
    const timeline = (await page('timeline')).replace(/<(style|script)[\s\S]*?<\/\1>/g, '');
    expect(timeline).toContain('Held at the depot');
    expect(timeline).toContain('Collected by the courier');
    // The generated app's timeline rail reads the bound archive time and the bound history.
    const events = runGeneratedStore(parcel.artifacts.react.files, `
process.stdout.write(JSON.stringify(store.collectionEvents(store.createStore({ latency: 0 }).get('pc_5'))));`) as Array<{ title: string; at: string; description: string }>;
    expect(events.map(event => [event.title, event.at])).toEqual(expect.arrayContaining([
      ['In transit', '2026-11-12T08:00:00Z'], ['Delivered', '2026-11-13T09:40:00Z'], ['Archived', '2026-11-20T10:00:00Z'],
    ]));
  });

  it('the bound last event takes recordedEvents as its values and is not offered on the form', () => {
    expect(parcel.schema.objectSchema!.latest_event!.enum).toEqual(['created', 'updated', 'held', 'cancellation_requested']);
    // A required text field with no values of its own is offered on the Edit form beside the composed controls; the last
    // event was, as free text.
    for (const framework of ['react', 'vue'] as const) {
      const offered = runGeneratedApplication(parcel.artifacts[framework].files, `process.stdout.write(JSON.stringify(app.supplementalFields.map((field) => field.name)));`);
      expect(offered, framework).toEqual([]);
    }
  });

  it('refuses a sample event the bound last event\'s recordedEvents do not list, and accepts it once they do (settled 2.4)', async () => {
    const definition = (events: string[]) => dump({
      object: { name: 'Shipment', version: '1.0.0', domain: 'test', description: 'A team\'s shipment that keeps its last event under its own name.' },
      traits: [{ name: 'lifecycle/Timestampable', fieldBindings: { last_event: 'latest_event' }, parameters: { recordedEvents: events } }],
      schema: {
        shipment_id: { type: 'string', required: true, description: 'Its id.' },
        latest_event: { type: 'string', required: true, description: 'The last thing that happened to it.' },
      },
      samples: [{ shipment_id: 'sh_1', latest_event: 'shipped' }],
    });
    const refused = await validate({ yaml: definition(['created', 'updated']) });
    expect(refused.valid).toBe(false);
    expect(refused.errors.map(error => error.message)).toEqual(['Composing Shipment with its traits failed: Invalid samples: sample 1 gives latest_event "shipped", which is not one of created, updated.']);
    const accepted = await validate({ yaml: definition(['created', 'updated', 'shipped']) });
    expect(accepted.errors).toEqual([]);
    expect(accepted.valid).toBe(true);
  });

  it('Subscription renamed the same way behaves as the shipped one, read back under the trait\'s names', () => {
    const shipped = shippedRun as Record<string, any>;
    // The script reaches the archive, the restore, an edit and a cancellation, so the comparison covers each write.
    expect(shipped.afterArchive.archivedIds).toContain('sub_northwind_business');
    expect(shipped.afterRestore.archivedIds).not.toContain('sub_northwind_business');
    expect(shipped.archivedCancel).toBe('This record cannot be cancelled in its current state');
    expect(shipped.archivedEvents.map((event: { title: string }) => event.title)).toContain('Archived');
    expect(shipped.editedRecord.state_history.at(-1)).toMatchObject({ title: 'Updated', reason: 'Edited: Plan name' });
    expect(shipped.cancelledRecord).toMatchObject({ last_event: 'cancellation_requested', last_event_at: NOW });
    expect(JSON.stringify(renamedRun)).not.toMatch(/"(state_history|last_event|last_event_at|is_archived|archived_at|stateHistory|lastEvent|lastEventAt|isArchived|archivedAt)"/);
    const { props, ...records } = renamedRun as Record<string, unknown>;
    expect({ ...(asTraitNames(records, recordNamesBack) as object), props: asTraitNames(props, propNamesBack) }).toEqual(shipped);
  });
});
