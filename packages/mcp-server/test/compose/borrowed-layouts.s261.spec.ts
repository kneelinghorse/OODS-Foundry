/**
 * Sprint 261 m02: borrowed layouts read right and build. A borrowed layout is a context composed in another context's
 * layout (a detail in the form layout, a workflow in the detail layout). Each fix of the mission is held here by what a
 * page carries, over every object Foundry loads and the two Sprint 259 team approvals, as the matrix composes them.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ToolError } from '../../src/errors/tool-error.js';
import { listObjects } from '../../src/objects/object-loader.js';
import type { UiElement, UiSchema } from '../../src/schemas/generated.js';
import { handle as generate } from '../../src/tools/code.generate.js';
import { handle as compose } from '../../src/tools/design.compose.js';
import { reloadDefinitions } from '../../src/tools/object.register.js';
import { JSDOM } from 'jsdom';
import { chromium } from 'playwright';

type Context = 'detail' | 'list' | 'form' | 'timeline' | 'card' | 'inline' | 'workflow';
type Layout = 'dashboard' | 'form' | 'detail' | 'list' | 'card' | 'timeline' | 'landing';
type Page = { object: string; context: Context; schema: UiSchema };

const nodes = (node: UiElement): UiElement[] => [node, ...(node.children ?? []).flatMap(nodes)];
/** The context a screen shows: its own for a single page, its workflow screen's for a workflow. */
const screenContext = (schema: UiSchema, screen: UiElement, context: Context): string =>
  context === 'workflow' ? schema.workflow?.screens.find(entry => entry.id === screen.id)?.context ?? 'unknown' : context;
const isSubmit = (node: UiElement): boolean => node.component === 'Button' && (node.props?.type === 'submit' || node.props?.label === 'Save');
/** The fields a node binds through its own props: `field` and every `…Field`. */
const boundBy = (node: UiElement): string[] => Object.entries(node.props ?? {}).flatMap(([key, value]) => (key === 'field' || key.endsWith('Field')) && typeof value === 'string' ? [value] : []);
/** A screen's read rows (a label over a value): label and the field its value binds. */
const readRows = (screen: UiElement): Array<{ label: string; field: string }> => nodes(screen).flatMap(node => {
  if (node.component !== 'Stack' || !/-read-field$/.test(node.id)) return [];
  const label = node.children?.find(child => child.component === 'Text' && child.props?.as === 'strong')?.props?.content;
  const field = node.children?.flatMap(boundBy)[0];
  return typeof label === 'string' && field ? [{ label, field }] : [];
});
const OTHER_THAN_FORM = ['detail', 'list', 'timeline', 'card', 'inline', 'workflow'] as const;

let home: string;
beforeAll(() => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), 's261-borrowed-'));
  const objects = path.join(home, 'objects');
  fs.mkdirSync(objects);
  for (const object of ['SpendApproval', 'SpendApprovalAuditable']) {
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

/** Every object in each context, in the layout: the pages that compose, and how many were refused or threw. */
async function composeEach(contexts: readonly Context[], layout?: Layout): Promise<{ pages: Page[]; refused: number; threw: number }> {
  const pages: Page[] = [];
  let refused = 0, threw = 0;
  for (const object of listObjects()) for (const context of contexts) {
    try {
      const result = await compose({ object, context, ...(layout ? { layout } : {}), options: { transient: true } } as never);
      if (result.status === 'ok') pages.push({ object, context, schema: result.schema }); else refused++;
    } catch (error) {
      if (!(error instanceof ToolError)) throw error;
      threw++;
    }
  }
  return { pages, refused, threw };
}

const composed = async (object: string, context: Context, layout?: Layout): Promise<UiSchema> => {
  const result = await compose({ object, context, ...(layout ? { layout } : {}), options: { transient: true } } as never);
  expect(result.status, JSON.stringify(result.errors)).toBe('ok');
  return result.schema;
};

describe('a page composed in the form layout that is not a form keeps no Save (settled 2.2, next step 1935)', () => {
  it('leaves no Save on any such page, and a workflow keeps the Save of its own form screen', async () => {
    const { pages, refused, threw } = await composeEach(OTHER_THAN_FORM, 'form');
    expect([pages.length, refused, threw]).toEqual([187, 14, 15]);
    const saves: string[] = [];
    let formScreens = 0;
    for (const { object, context, schema } of pages) for (const screen of schema.screens) {
      const found = nodes(screen).filter(node => isSubmit(node) || /^form-actions-\d+$/.test(node.id));
      if (screenContext(schema, screen, context) === 'form') {
        formScreens++;
        expect(found.filter(isSubmit), `${object}'s workflow form screen`).toHaveLength(1);
      } else saves.push(...found.map(node => `${object}/${context} ${screen.id}: ${node.id}`));
    }
    expect(saves).toEqual([]);
    expect(formScreens).toBe(25);
  }, 120_000);

  it('keeps the Save of every form, in its own layout and named', async () => {
    for (const layout of [undefined, 'form'] as const) {
      const { pages } = await composeEach(['form'], layout);
      expect(pages).toHaveLength(28);
      for (const { object, schema } of pages) expect(schema.screens.flatMap(nodes).filter(isSubmit), object).toHaveLength(1);
    }
  }, 60_000);

  it("draws no Save on Approval's detail in the form layout, in HTML and React", async () => {
    const schema = await composed('Approval', 'detail', 'form');
    const html = await generate({ schema, framework: 'html', profile: 'build' });
    expect(html.status, JSON.stringify(html.errors)).toBe('ok');
    expect(html.code).not.toMatch(/<button[^>]*type="submit"|>Save</);
    const react = await generate({ schema, framework: 'react', profile: 'build' });
    expect(react.status, JSON.stringify(react.errors)).toBe('ok');
    expect(react.code).not.toMatch(/type="submit"|>Save</);
  }, 30_000);
});

describe('a party reads as one row on a page composed in the form layout (settled 2.2, next step 1935)', () => {
  // The ids the form layout parted from their names (it hid the read-only name and dropped the id's hint to it, and 3b put
  // the name back without the hint): 30 rows in 9 compositions.
  const PARTED: Array<[string, Context, string[]]> = [
    ...['Approval', 'SpendApproval', 'SpendApprovalAuditable'].map(object => [object, 'detail', ['asked_of', 'answered_by', 'answered_for']] as [string, Context, string[]]),
    ...(['detail', 'workflow'] as const).map(context => ['Grant', context, ['replaces', 'first_grant', 'ended_by']] as [string, Context, string[]]),
    ...(['detail', 'workflow'] as const).map(context => ['Task', context, ['subject', 'parent', 'origin']] as [string, Context, string[]]),
    ['Closure', 'detail', ['closes', 'for']],
    ['Memory', 'detail', ['about', 'made_by', 'kept_by', 'kept_for', 'grant', 'replaced_by', 'removed_by']],
  ];

  it('puts no two read rows of different fields under one label', async () => {
    const { pages } = await composeEach(OTHER_THAN_FORM, 'form');
    expect(pages).toHaveLength(187);
    const pairs: string[] = [];
    for (const { object, context, schema } of pages) for (const screen of schema.screens) {
      const labelled = new Map<string, Set<string>>();
      for (const { label, field } of readRows(screen)) labelled.set(label, new Set([...(labelled.get(label) ?? []), field]));
      for (const [label, fields] of labelled) if (fields.size > 1) pairs.push(`${object}/${context} ${screen.id}: ${label} (${[...fields].join(' + ')})`);
    }
    expect(pairs).toEqual([]);
  }, 120_000);

  it.each(PARTED)('reads each party of %s/%s once, by its name, and keeps its id in the record', async (object, context, parties) => {
    expect(parties.length).toBeGreaterThan(0);
    const schema = await composed(object, context, 'form');
    const screens = schema.screens.map(screen => readRows(screen).map(row => row.field));
    for (const party of parties) {
      expect(schema.objectSchema, party).toHaveProperty(`${party}_id`);
      expect(screens.flat(), party).not.toContain(`${party}_id`);
      // One row per screen that shows the party, by its name; a workflow shows it on its detail screen at least.
      const named = screens.map(fields => fields.filter(field => field === `${party}_name`).length);
      expect(Math.max(...named), party).toBe(1);
    }
  }, 30_000);
});

describe("a page composed in the form layout names its record as the record's own page does (settled 2.2, next step 1935)", () => {
  const titleFields = (schema: UiSchema): unknown[] => schema.screens.flatMap(nodes).filter(node => node.component === 'DetailHeader').map(node => node.props?.titleField ?? node.props?.field);

  it('titles every detail in the form layout by the field its own detail page uses', async () => {
    const own = new Map((await composeEach(['detail'])).pages.map(({ object, schema }) => [object, titleFields(schema)[0]]));
    const { pages } = await composeEach(['detail'], 'form');
    expect(pages).toHaveLength(35);
    const differ = pages.flatMap(({ object, schema }) => titleFields(schema).filter(field => own.get(object) !== undefined && field !== own.get(object)).map(field => `${object}: ${String(field)}, its own detail ${String(own.get(object))}`));
    expect(differ).toEqual([]);
  }, 60_000);

  it.each(['Approval', 'SpendApproval', 'SpendApprovalAuditable'])("titles %s's detail in the form layout by its name", async object => {
    const schema = await composed(object, 'detail', 'form');
    expect(titleFields(schema)).toEqual(['name']);
    expect(schema.objectSchema).toHaveProperty('name');
  }, 30_000);
});

describe("the Approval family's other pages in the form layout are still refused, naming what the heading no longer shows (settled 2.2)", () => {
  const FOUR = ['the thing', 'the level', 'who is asking', 'who it is asked for'];
  const FIVE = ['the thing', 'exactly what was shown', 'the level', 'who is asking', 'who it is asked for'];
  it.each(['Approval', 'SpendApproval', 'SpendApprovalAuditable'])('%s', async object => {
    for (const [context, facts] of [['list', FOUR], ['inline', FOUR], ['workflow', FOUR], ['timeline', FIVE], ['card', FIVE]] as const) {
      const error = await compose({ object, context, layout: 'form', options: { transient: true } } as never).then(() => undefined, (caught: unknown) => caught);
      expect(error, `${object}/${context}`).toBeInstanceOf(ToolError);
      expect((error as ToolError).opiCode, `${object}/${context}`).toBe('OODS-V221');
      expect(((error as ToolError).details as { facts?: string[] } | undefined)?.facts, `${object}/${context}`).toEqual(facts);
    }
  }, 30_000);
});

describe('a page composed in the detail layout that is not a detail names its tabs and keeps no empty one (settled 2.2, next step 1935)', () => {
  const NUMBERED = /(?:^Tab \d+$)|(?: \d+$)/;
  /** What a tab panel holds, as R2's scan reads it: a bound field, words, a chart or a collection below it. */
  const holdsSomething = (panel: UiElement): boolean => nodes(panel).some(node => node !== panel && (boundBy(node).length > 0
    || (node.component !== 'Stack' && ['content', 'text', 'title', 'message', 'label'].some(key => typeof node.props?.[key] === 'string'))
    || Boolean((node as { chart?: unknown }).chart) || Boolean(node.collection)));
  const tabPanels = (schema: UiSchema, context: Context) => schema.screens.flatMap(screen => nodes(screen).filter(node => node.component === 'Tabs' && !node.collectionControl)
    .flatMap(tabs => (tabs.children ?? []).map(panel => ({ screen: screenContext(schema, screen, context), panel }))));

  it('leaves no numbered tab label and no empty panel but the two that hold Decision\'s classification editor', async () => {
    const { pages } = await composeEach(['list', 'form', 'timeline', 'card', 'inline', 'workflow'], 'detail');
    expect(pages).toHaveLength(195);
    const numbered: string[] = [];
    const empty: string[] = [];
    for (const { object, context, schema } of pages) for (const { screen, panel } of tabPanels(schema, context)) {
      const label = panel.props?.label;
      const where = `${object}/${context}${context === 'workflow' ? ` ${screen} screen` : ''}: ${typeof label === 'string' ? label : panel.id}`;
      if (typeof label === 'string' && NUMBERED.test(label)) numbered.push(where);
      // An editor is the panel's content even with no field bound: R2's scan counts it empty, as it does here.
      if (!holdsSomething(panel)) empty.push(`${where}${nodes(panel).some(node => node.component === 'ClassificationEditor') ? ' (ClassificationEditor)' : ''}`);
    }
    expect(numbered).toEqual([]);
    expect(empty).toEqual(['Decision/form: Overview (ClassificationEditor)', 'Decision/workflow form screen: Overview (ClassificationEditor)']);
  }, 120_000);

  it("names the tabs of Approval's workflow in the detail layout by what they show", async () => {
    const schema = await composed('Approval', 'workflow', 'detail');
    const labels = Object.fromEntries(schema.screens.map(screen => [screenContext(schema, screen, 'workflow'),
      nodes(screen).filter(node => node.component === 'Tabs' && !node.collectionControl).flatMap(tabs => (tabs.children ?? []).map(panel => panel.props?.label))]));
    expect(labels).toEqual({
      list: ['Overview', 'Status & History', 'Dates & History'],
      detail: ['Details'],
      form: ['Overview', 'Dates & History'],
      timeline: ['Status', 'Dates & History'],
    });
  }, 30_000);
});

describe('tab labels a caller gives are kept as given (settled 2.2)', () => {
  it("keeps a caller's numbered label on a page composed in the detail layout", async () => {
    const result = await compose({ object: 'Approval', context: 'list', layout: 'detail', preferences: { tabLabels: ['Overview', 'Details 2', 'Details 3'] }, options: { transient: true } } as never);
    expect(result.status, JSON.stringify(result.errors)).toBe('ok');
    const labels = result.schema.screens.flatMap(nodes).filter(node => node.component === 'Tabs' && !node.collectionControl).flatMap(tabs => (tabs.children ?? []).map(panel => panel.props?.label));
    // "Details 2" is the caller's and stays; the caller's "Details 3" named a panel that holds nothing, which goes.
    expect(labels).toEqual(['Overview', 'Details 2', 'Dates & History']);
  }, 30_000);
});

describe('what composes in the form layout generates in Vue as it does in HTML and React (settled 2.3, next step 1930)', () => {
  it('generates in Vue every page composed in the form layout that generates in HTML', async () => {
    const { pages } = await composeEach(OTHER_THAN_FORM, 'form');
    const refused: string[] = [];
    let html = 0;
    for (const { object, context, schema } of pages) {
      if ((await generate({ schema, framework: 'html', profile: 'build' })).status !== 'ok') continue;
      html++;
      const vue = await generate({ schema, framework: 'vue', profile: 'build', options: { typescript: true, styling: 'tokens' } } as never);
      if (vue.status !== 'ok') refused.push(`${object}/${context}: ${(vue.errors ?? []).map(error => error.message).join('; ')}`);
    }
    expect(refused).toEqual([]);
    // All 187: settled 2.3's G makes the six that generated in no framework generate (below).
    expect(html).toBe(187);
  }, 180_000);

  it.each(['inline', 'card', 'list', 'timeline', 'workflow'] as const)("reads Article's reading time as text in Vue, in its %s in the form layout", async context => {
    const schema = await composed('Article', context, 'form');
    const vue = await generate({ schema, framework: 'vue', profile: 'build', options: { typescript: true, styling: 'tokens' } } as never);
    expect(vue.status, JSON.stringify(vue.errors)).toBe('ok');
    expect(vue.artifact?.files.map(file => file.contents).join('\n')).toContain(`:modelValue="String(readingTimeMinutes ?? '')"`);
  }, 30_000);
});

describe('a trait component that names its own fields keeps them in the form layout (settled 2.3, next step 1930)', () => {
  it.each([
    ['Agent', 'detail', 'MembershipPanel'],
    ['Agent', 'workflow', 'MembershipPanel'],
    ['Plan', 'list', 'OwnerBadge'],
    ['Plan', 'workflow', 'OwnerBadge'],
    ['Subscription', 'timeline', 'PaymentEventTimeline'],
    ['Subscription', 'workflow', 'PaymentEventTimeline'],
  ] as const)('%s/%s in the form layout generates in HTML, React and Vue, its %s given no field of the slot', async (object, context, component) => {
    const schema = await composed(object, context, 'form');
    const placed = schema.screens.flatMap(nodes).filter(node => node.component === component);
    expect(placed.length, component).toBeGreaterThan(0);
    for (const node of placed) {
      expect(node.props?.field, component).toBeUndefined();
      expect(boundBy(node).length, component).toBeGreaterThan(0);
    }
    for (const framework of ['html', 'react', 'vue'] as const) {
      const result = await generate({ schema, framework, profile: 'build' });
      expect(result.status, `${framework}: ${JSON.stringify(result.errors)}`).toBe('ok');
    }
  }, 30_000);
});

describe("a date picker on a page composed in the form layout is a date's control (settled 2.4)", () => {
  const typeOf = (schema: UiSchema, field: unknown): string | undefined => typeof field === 'string' ? schema.objectSchema?.[field]?.type.replace(/\?$/, '') : undefined;

  it('binds no date picker to a field that is not a date on any page composed in the form layout', async () => {
    const { pages } = await composeEach(OTHER_THAN_FORM, 'form');
    expect(pages).toHaveLength(187);
    const wrong = pages.flatMap(({ object, context, schema }) => schema.screens.flatMap(nodes)
      .filter(node => node.component === 'DatePicker' && typeOf(schema, node.props?.field) && !['date', 'datetime'].includes(typeOf(schema, node.props?.field)!))
      .map(node => `${object}/${context}: ${String(node.props?.field)} (${typeOf(schema, node.props?.field)})`));
    expect(wrong).toEqual([]);
  }, 120_000);

  it.each([
    ['Article', 'list', 'reading_time_minutes'],
    ['Sprint', 'card', 'start_date'],
    ['Sprint', 'card', 'end_date'],
    ['User', 'inline', 'timezone'],
  ] as const)("edits %s's %s %s in a text or number box", async (object, context, field) => {
    const schema = await composed(object, context, 'form');
    const controls = schema.screens.flatMap(nodes).filter(node => node.props?.field === field && ['Input', 'DatePicker'].includes(node.component));
    expect(controls.map(node => node.component)).toEqual(['Input']);
  }, 30_000);
});

describe("the list layout's toolbar stays on the list (settled 2.5, next step 1931)", () => {
  // R1's toolbar scan: a plain control left in a toolbar slot, or the slot filler's primary search or filter, outside a list.
  const PLAIN = new Set(['SearchInput', 'Select', 'Input', 'Combobox', 'SegmentedControl', 'DatePicker', 'Checkbox', 'Switch', 'Toggle', 'Textarea', 'FilterPanel']);
  const toolbarControl = (node: UiElement): boolean => !node.collectionControl && !node.children?.length && PLAIN.has(node.component)
    && (node.meta?.intent === 'slot:search' || node.meta?.intent === 'slot:filters' || /(?:^|-)primary-(?:search|filters)-/.test(node.id));

  it('leaves no search box or filter control on a screen that is not a list, and a workflow keeps its list search and filter', async () => {
    const { pages } = await composeEach(['detail', 'form', 'timeline', 'card', 'inline', 'workflow'], 'list');
    const controls = (screen: UiElement) => nodes(screen).flatMap(node => node.collectionControl ? [node.collectionControl] : []);
    const left: string[] = [];
    let workflows = 0;
    for (const { object, context, schema } of pages) for (const screen of schema.screens) {
      const kind = screenContext(schema, screen, context);
      if (kind === 'list') {
        // A workflow composes its list screen in the list context: it keeps every collection control the list has.
        workflows++;
        const list = await composed(object, 'list', 'list');
        expect(controls(screen), `${object}'s workflow list`).toEqual(controls(list.screens[0]!));
        expect(controls(screen), `${object}'s workflow list`).toContain('search');
        continue;
      }
      left.push(...nodes(screen).filter(toolbarControl).map(node => `${object}/${context} ${kind}: ${node.component} ${node.id}`));
    }
    expect(left).toEqual([]);
    expect([pages.length, workflows]).toEqual([195, 28]);
  }, 120_000);

  it.each(['Article', 'Media'])("keeps %s's classification panel on its detail in the list layout", async object => {
    const schema = await composed(object, 'detail', 'list');
    expect(schema.screens.flatMap(nodes).filter(node => node.component === 'ClassificationPanel')).toHaveLength(1);
  }, 30_000);
});

describe('every workflow that generates React types each screen with every state its app passes (settled 2.6)', () => {
  // The generated workflow app's own UIState (codegen/workflow-emitter.ts), passed to every screen as uiState.
  const APP_STATES = ['loading', 'empty', 'error', 'success'];

  it('names loading, empty, error and success on every screen that reads uiState, in the default layout and all seven', async () => {
    const short: string[] = [];
    let workflows = 0;
    for (const layout of [undefined, 'dashboard', 'form', 'detail', 'list', 'card', 'timeline', 'landing'] as const) {
      const { pages } = await composeEach(['workflow'], layout);
      for (const { object, schema } of pages) {
        const react = await generate({ schema, framework: 'react', profile: 'build', options: { typescript: true, styling: 'tokens' } } as never);
        if (react.status !== 'ok') continue;
        workflows++;
        for (const file of react.artifact?.files ?? []) {
          const union = /export type GeneratedUIState = ([^;]+);/.exec(file.contents)?.[1];
          if (!union) continue;
          const states = union.split('|').map(state => state.trim().replace(/^'|'$/g, ''));
          const missing = APP_STATES.filter(state => !states.includes(state));
          if (missing.length) short.push(`${object}/${layout ?? 'default'} ${file.path}: no ${missing.join(', ')}`);
        }
      }
    }
    expect(short).toEqual([]);
    // 210 at 9e00eda6a0, and the three that settled 2.3's G makes generate (Agent's, Plan's and Subscription's in the form layout).
    expect(workflows).toBe(213);
  }, 600_000);
});

describe('a nullable field bound to a text, number or date field reads as empty when the record has no value (settled 2.7)', () => {
  it.each(['card', 'inline', 'timeline', 'workflow'] as const)("binds Decision's superseded date one way as `supersededAt ?? ''` in React and Vue, in its %s in the form layout", async context => {
    const schema = await composed('Decision', context, 'form');
    const code: Record<string, string> = {};
    for (const framework of ['react', 'vue'] as const) {
      const result = await generate({ schema, framework, profile: 'build', options: { typescript: true, styling: 'tokens' } } as never);
      expect(result.status, `${framework}: ${JSON.stringify(result.errors)}`).toBe('ok');
      code[framework] = (result.artifact?.files ?? []).map(file => file.contents).join('\n');
    }
    expect(code.react).toContain(`label="Superseded at" value={supersededAt ?? ''}`);
    expect(code.react).not.toContain('value={supersededAt}');
    expect(code.vue).toContain(`label="Superseded at" :modelValue="supersededAt ?? ''"`);
    expect(code.vue).not.toContain('v-model="supersededAt"');
  }, 30_000);
});

describe('a status timeline with no history draws its fields as rows, whatever sits beside them (settled 2.8)', () => {
  it('keeps every timeline list a list of items, on every page composed in the detail layout', async () => {
    const { pages } = await composeEach(['detail', 'list', 'form', 'timeline', 'card', 'inline', 'workflow'], 'detail');
    const wrong: string[] = [];
    let lists = 0;
    for (const { object, context, schema } of pages) {
      const html = await generate({ schema, framework: 'html', profile: 'build' });
      if (html.status !== 'ok') continue;
      for (const file of (html.artifact?.files ?? []).filter(entry => entry.path.endsWith('.html'))) {
        for (const list of new JSDOM(file.contents).window.document.querySelectorAll('ol[data-timeline-events]')) {
          lists++;
          const others = [...list.children].filter(child => child.tagName !== 'LI').map(child => child.tagName.toLowerCase());
          if (others.length) wrong.push(`${object}/${context}: ${[...new Set(others)].join(', ')} in the timeline list`);
        }
      }
    }
    expect(wrong).toEqual([]);
    expect(lists).toBeGreaterThan(0);
  }, 300_000);
});

describe('a generated app passes events only to a screen that draws them (settled 2.9)', () => {
  const declaresEvents = (screen: string) => /^\s*events\??:/m.test(screen);

  it('passes the record events to the screen of every app composed in the timeline layout exactly when the screen declares them', async () => {
    const { pages } = await composeEach(['card', 'detail', 'form', 'inline', 'list', 'timeline'], 'timeline');
    const wrong: string[] = [];
    const apps = { withEvents: 0, without: 0 };
    for (const { object, context, schema } of pages) for (const framework of ['react', 'vue'] as const) {
      const result = await generate({ schema, framework, profile: 'build', options: { typescript: true, styling: 'tokens', output: 'application' } } as never);
      if (result.status !== 'ok') continue;
      const files = result.artifact?.files ?? [];
      const app = files.find(file => /^src\/App\.(tsx|vue)$/.test(file.path))?.contents ?? '';
      const screen = files.find(file => /^src\/GeneratedUI\.(tsx|vue)$/.test(file.path))?.contents ?? '';
      const passes = /"events":/.test(app), declares = declaresEvents(screen);
      if (passes !== declares) wrong.push(`${object}/${context} ${framework}: ${passes ? 'passes events its screen does not declare' : 'declares events its app does not pass'}`);
      if (declares) apps.withEvents++; else apps.without++;
    }
    expect(wrong).toEqual([]);
    // Per framework: the 33 timelines draw the record's events; the 167 apps of the other five contexts draw none (35
    // cards, 33 details, 28 forms, 36 inline pages, 35 lists), and 166 of them were passed events before.
    expect(apps).toEqual({ withEvents: 66, without: 334 });
  }, 600_000);
});

describe("a Vue screen declares each placed chart's render it reads (settled 2.10)", () => {
  it('declares every chart render a Vue screen binds, on every page composed in the dashboard layout', async () => {
    const { pages } = await composeEach(['detail', 'list', 'form', 'timeline', 'card', 'inline', 'workflow'], 'dashboard');
    const undeclared: string[] = [];
    let reads = 0;
    for (const { object, context, schema } of pages) {
      const vue = await generate({ schema, framework: 'vue', profile: 'build', options: { typescript: true, styling: 'tokens' } } as never);
      if (vue.status !== 'ok') continue;
      for (const file of (vue.artifact?.files ?? []).filter(entry => entry.path.endsWith('.vue'))) {
        // A placed chart binds each render as `:svg="svg ?? defaultChartSvg"`: the screen's props must name it.
        for (const [, prop] of file.contents.matchAll(/:(\w+)="\1 \?\? defaultChart\w+"/g)) {
          reads++;
          if (!new RegExp(`^\\s*${prop}\\?: string;`, 'm').test(file.contents)) undeclared.push(`${object}/${context} ${file.path}: ${prop}`);
        }
      }
    }
    expect(undeclared).toEqual([]);
    expect(reads).toBeGreaterThan(0);
  }, 300_000);
});

describe('a page composed in the form layout that is not a form is named by its screen, not by a field its title slot picked up (settled 2.11)', () => {
  // A workflow's screens prefix the ids of their nodes with the screen's name (timeline-form-title-1).
  const strayTitle = (node: UiElement): boolean => /(?:^|-)form-title-\d+$/.test(node.id) && node.meta?.intent === 'slot:title' && node.component === 'Text'
    && (node.props?.as === 'h1' || node.props?.level === 1) && typeof node.props?.field === 'string';

  it('titles no page or workflow screen by a field', async () => {
    const { pages } = await composeEach(OTHER_THAN_FORM, 'form');
    const titled = pages.flatMap(({ object, context, schema }) => schema.screens.flatMap(screen => nodes(screen).filter(strayTitle)
      .map(node => `${object}/${context} ${screenContext(schema, screen, context)}: ${String(node.props?.field)}`)));
    expect(titled).toEqual([]);
  }, 120_000);

  it.each([
    ['Decision', 'timeline', 'Decision timeline'],
    ['Usage', 'card', 'Usage'],
  ] as const)("names %s's %s in the form layout %j, by its screen", async (object, context, heading) => {
    const html = await generate({ schema: await composed(object, context, 'form'), framework: 'html', profile: 'build' });
    expect(html.status, JSON.stringify(html.errors)).toBe('ok');
    const page = html.artifact!.files.find(file => file.path.endsWith('.html'))!.contents;
    expect([...new JSDOM(page).window.document.querySelectorAll('h1')].map(node => node.textContent?.trim())).toEqual([heading]);
  }, 30_000);
});

describe('a generated workflow app lists every package it imports (settled 2.14, found by the release type-check)', () => {
  // A bare import names a package the app must list: npm otherwise installs it as another package's peer, at a version
  // of its own choosing (vue beside @vue/server-renderer's own runtime: two runtimes, and vue-tsc overflows).
  const IMPORT = /(?:^|[\s;}])(?:import|export)\s+(?:type\s+)?(?:[\w*{}\s,$]+?\s+from\s+)?['"]([^'"\n]+)['"]|import\(\s*['"]([^'"\n]+)['"]\s*\)|@import\s+(?:url\()?['"]([^'"\n]+)['"]/gm;
  const packagesOf = (contents: string): string[] => [...contents.matchAll(IMPORT)]
    .map(match => match[1] ?? match[2] ?? match[3] ?? '')
    .filter(spec => spec && !spec.startsWith('.') && !spec.startsWith('/') && !spec.startsWith('node:'))
    .map(spec => spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]!);

  it('lists every package its files import, for every workflow in the default layout and all seven, in React and Vue', async () => {
    const unlisted = new Set<string>();
    const apps = { react: 0, vue: 0 };
    for (const layout of [undefined, 'dashboard', 'form', 'detail', 'list', 'card', 'timeline', 'landing'] as const) {
      const { pages } = await composeEach(['workflow'], layout);
      for (const { object, schema } of pages) for (const framework of ['react', 'vue'] as const) {
        const result = await generate({ schema, framework, profile: 'build', options: { typescript: true, styling: 'tokens' } } as never);
        if (result.status !== 'ok') continue;
        apps[framework]++;
        const files = result.artifact?.files ?? [];
        const manifest = JSON.parse(files.find(file => file.path === 'package.json')!.contents) as { dependencies?: object; devDependencies?: object };
        const listed = new Set([...Object.keys(manifest.dependencies ?? {}), ...Object.keys(manifest.devDependencies ?? {})]);
        for (const file of files) for (const name of packagesOf(file.contents)) {
          if (!listed.has(name)) unlisted.add(`${object}/${layout ?? 'default'} ${framework}: ${name}`);
        }
      }
    }
    expect([...unlisted]).toEqual([]);
    expect(apps).toEqual({ react: 213, vue: 213 });
  }, 900_000);

  it.each(['Product', 'Collection'])("lists vue at the catalog's version in %s's Vue workflow in the dashboard layout", async (object) => {
    const vue = await generate({ schema: await composed(object, 'workflow', 'dashboard'), framework: 'vue', profile: 'build', options: { typescript: true, styling: 'tokens' } } as never);
    expect(vue.status, JSON.stringify(vue.errors)).toBe('ok');
    const manifest = JSON.parse(vue.artifact!.files.find(file => file.path === 'package.json')!.contents) as { dependencies: Record<string, string> };
    expect(manifest.dependencies).toMatchObject({ vue: '3.5.42', '@vue/server-renderer': '3.5.42' });
  }, 60_000);
});

describe("a detail header's buttons sit beside its title, whatever else the header holds (settled 2.14)", () => {
  // A detail composed in the card or timeline layout puts a read field in its header block. The read rows' two columns
  // (s221-m02) out-ranked the header's own grid (s222-m03), so the heading and its buttons shared one full-width row and
  // the buttons covered a long title: Relationship's "Harbor Channel — Summit Outfitters".
  const holdsHeader = (stack: Element): boolean => {
    const kids = [...stack.children];
    return kids.some(kid => kid.getAttribute('data-oods-component') === 'DetailHeader') && kids.some(kid => kid.classList.contains('oods-action-bar'))
      && kids.some(kid => kid.getAttribute('data-oods-component') === 'Stack' && kid.id.endsWith('-read-field'));
  };

  it('keeps the heading and its buttons apart on every page whose header holds a read field, at 1440 and 390', async () => {
    const pages: Array<{ key: string; html: string }> = [];
    for (const layout of ['card', 'timeline'] as const) {
      const { pages: composedPages } = await composeEach(['detail', 'list', 'form', 'timeline', 'card', 'inline', 'workflow'], layout);
      for (const { object, context, schema } of composedPages) {
        const html = await generate({ schema, framework: 'html', profile: 'build' });
        if (html.status !== 'ok') continue;
        const page = html.artifact!.files.find(file => file.path.endsWith('.html'))!.contents;
        if (!page.includes('oods-action-bar') || !page.includes('-read-field"') || !page.includes('data-oods-component="DetailHeader"')) continue;
        if ([...new JSDOM(page).window.document.querySelectorAll('[data-oods-component="Stack"]')].some(holdsHeader)) pages.push({ key: `${object}/${context}/${layout}`, html: page });
      }
    }
    const browser = await chromium.launch();
    const crossed: string[] = [];
    try {
      for (const width of [1440, 390]) {
        const tab = await browser.newPage({ viewport: { width, height: 900 } });
        for (const { key, html } of pages) {
          await tab.setContent(html, { waitUntil: 'load' });
          const found = await tab.evaluate(() => {
            const box = (element: Element) => element.getBoundingClientRect();
            const meets = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
            return [...document.querySelectorAll('.oods-action-bar')].flatMap(bar => {
              const heading = bar.parentElement?.querySelector(':scope > [data-oods-component="DetailHeader"] > :is(h1, h2)');
              if (!heading) return [];
              const range = document.createRange(); range.selectNodeContents(heading);
              const text = [...range.getClientRects()];
              const buttons = [...bar.querySelectorAll('button, a')].map(box);
              return text.some(line => buttons.some(button => meets(line, button))) || meets(box(heading), box(bar)) ? [heading.textContent ?? ''] : [];
            });
          });
          crossed.push(...found.map(title => `${key} at ${width}: ${title}`));
        }
        await tab.close();
      }
    } finally {
      await browser.close();
    }
    expect(crossed).toEqual([]);
    // Over every layout, only these two of the 1,809 pages that generate hold a read field in a detail header's block
    // (435 such blocks): Relationship's detail in the card and the timeline layout.
    expect(pages.map(page => page.key)).toEqual(['Relationship/detail/card', 'Relationship/detail/timeline']);
  }, 600_000);
});
