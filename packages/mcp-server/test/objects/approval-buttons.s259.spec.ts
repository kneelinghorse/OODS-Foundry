/**
 * s259-m04 (next step 1916, the button half of part 1): the approval check sees approve and decline buttons.
 *
 * A record's declared actions (Stateful `actions`) each move its answer. Compose binds them at a detail's root, and the
 * generated app draws each as a button in the screen's action bar, outside every tab panel and dialog. The approval-facts
 * rule counted only a control bound to the status, so a page offering Approve and Decline passed with the facts in
 * another tab, or with none of them. It now counts each declared action bound at a screen root as an answer (settled
 * 4.1). Compose keeps the facts beside the buttons: when such a detail has more than one panel, the rows the rule holds
 * leave the Tabs, in the order they had, for one Stack just before it (settled 4.3). A plain Button is still not an
 * answer, since what it does is the product's own code (settled 4.2).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { clearObjectCache } from '../../src/objects/object-loader.js';
import { clearTraitCache } from '../../src/objects/trait-loader.js';
import { handle as compose } from '../../src/tools/design.compose.js';
import { handle as generate } from '../../src/tools/code.generate.js';
import { handle as register } from '../../src/tools/object.register.js';
import type { UiElement, UiSchema } from '../../src/schemas/generated.js';

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures/s259-approval');
const FRAMEWORKS = ['html', 'react', 'vue'] as const;
/** The fields of the facts the rule holds, as the team approval binds them. */
const FACTS = ['subject_name', 'shown', 'level', 'meaning', 'requested_by_name', 'requested_for_name'];
/** s259-m05: the buttons are bound at the screen's root, outside the tabs, so each fact is in a tab panel the answer is not in. */
const EACH_IN_A_PANEL = '(the thing is in a tab panel the answer is not in; exactly what was shown is in a tab panel the answer is not in; the level is in a tab panel the answer is not in; the meaning is in a tab panel the answer is not in; who is asking is in a tab panel the answer is not in; who it is asked for is in a tab panel the answer is not in)';

let home: string;
const previous = { objects: process.env.OODS_OBJECTS_DIR, traits: process.env.OODS_TRAITS_DIR, store: process.env.MCP_SCHEMA_STORE_ROOT };
beforeAll(() => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'oods-s259-m04-'));
  for (const kind of ['objects', 'traits']) fs.mkdirSync(path.join(home, kind));
  for (const file of ['SpendApproval.object.yaml', 'SpendApprovalAuditable.object.yaml']) fs.copyFileSync(path.join(FIXTURES, file), path.join(home, 'objects', file));
  Object.assign(process.env, { OODS_OBJECTS_DIR: path.join(home, 'objects'), OODS_TRAITS_DIR: path.join(home, 'traits'), MCP_SCHEMA_STORE_ROOT: home });
  clearTraitCache(); clearObjectCache();
});
afterAll(() => {
  for (const [key, value] of [['OODS_OBJECTS_DIR', previous.objects], ['OODS_TRAITS_DIR', previous.traits], ['MCP_SCHEMA_STORE_ROOT', previous.store]] as const) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
  clearTraitCache(); clearObjectCache();
  fs.rmSync(home, { recursive: true, force: true });
});

const nodes = (node: UiElement): UiElement[] => [node, ...(node.children ?? []).flatMap(nodes)];
const all = (schema: UiSchema): UiElement[] => schema.screens.flatMap(nodes);
/** The field a read row shows. */
const shows = (row: UiElement) => row.children?.find(child => child.meta?.intent === 'read-only-field')?.props?.field as string | undefined;
/** The read rows bound to the facts, in the order the page holds them. */
const factRows = (node: UiElement) => nodes(node).filter(row => row.id.endsWith('-read-field') && FACTS.includes(shows(row) ?? ''));
const kept = (): UiSchema => JSON.parse(fs.readFileSync(path.join(FIXTURES, 'SpendApprovalAuditable.detail.0.22.0.json'), 'utf8'));

async function composed(input: Record<string, unknown>): Promise<UiSchema> {
  const result = await compose({ ...input, options: { transient: true } } as never);
  expect(result.status, JSON.stringify(result.errors)).toBe('ok');
  return result.schema as UiSchema;
}
const generateOf = (schema: UiSchema, framework: (typeof FRAMEWORKS)[number]) =>
  generate({ schema, framework, profile: 'build', options: { typescript: true, styling: 'tokens' } } as never);
async function generates(schema: UiSchema) {
  for (const framework of FRAMEWORKS) {
    const out = await generateOf(schema, framework);
    expect(out.status, `${framework}: ${JSON.stringify(out.errors)}`).toBe('ok');
  }
}
async function refused(schema: UiSchema, words: string) {
  for (const framework of FRAMEWORKS) {
    const out = await generateOf(schema, framework);
    expect(out.status, framework).toBe('error');
    expect(out.errors?.[0], framework).toMatchObject({ code: 'OODS-V221', message: expect.stringContaining(words) });
    expect(out.artifact).toBeUndefined();
  }
}
/** The Stack settled 4.3 puts just before a Tabs, or undefined. */
function factsBefore(schema: UiSchema, tabs: UiElement): UiElement | undefined {
  const parent = all(schema).find(node => node.children?.includes(tabs));
  const before = parent?.children?.[parent.children.indexOf(tabs) - 1];
  return before?.id === `${tabs.id}-approval-facts` ? before : undefined;
}

describe('a team approval whose lifecycle declares Approve and Decline (settled 4.1, 4.3)', () => {
  it('binds both at its detail\'s root, keeps its default detail\'s single panel, and its detail and form generate', async () => {
    const detail = await composed({ object: 'SpendApproval', context: 'detail' });
    expect(Object.keys(detail.screens[0]!.bindings ?? {})).toEqual(expect.arrayContaining(['onApprove', 'onDecline']));
    const tabs = all(detail).filter(node => node.component === 'Tabs');
    expect(tabs.map(node => node.children?.length)).toEqual([1]);
    expect(factRows(tabs[0]!).map(shows)).toEqual(expect.arrayContaining(FACTS));
    expect(all(detail).some(node => node.id.endsWith('-approval-facts'))).toBe(false);
    await generates(detail);
    await generates(await composed({ object: 'SpendApproval', context: 'form' }));
  });

  it('puts its Auditable copy\'s facts in one Stack just before its Tabs, in the order they had, and the detail generates', async () => {
    const detail = await composed({ object: 'SpendApprovalAuditable', context: 'detail' });
    const tabs = all(detail).find(node => node.component === 'Tabs')!;
    expect(tabs.children).toHaveLength(2);
    const facts = factsBefore(detail, tabs);
    expect(facts?.component).toBe('Stack');
    // The rows 0.22.0 drew in its first panel, unchanged and in the same order, and none is left in a panel.
    expect(facts!.children).toEqual(factRows(kept().screens[0]!));
    expect(facts!.children!.map(shows)).toEqual(FACTS);
    expect(factRows(tabs)).toEqual([]);
    await generates(detail);
  });

  it('does the same with tabLabels and in its workflow, and both generate', async () => {
    const labelled = await composed({ object: 'SpendApprovalAuditable', context: 'detail', preferences: { tabLabels: ['Ask', 'Answer', 'History'] } });
    const workflow = await composed({ object: 'SpendApprovalAuditable', context: 'workflow' });
    for (const schema of [labelled, workflow]) {
      const tabs = all(schema).filter(node => node.component === 'Tabs');
      expect(tabs).toHaveLength(1);
      expect(factsBefore(schema, tabs[0]!)?.children?.map(shows).sort()).toEqual([...FACTS].sort());
      expect(factRows(tabs[0]!)).toEqual([]);
      await generates(schema);
    }
    expect(all(labelled).find(node => node.component === 'Tabs')!.children!.map(panel => panel.props?.label)).toEqual(['Ask', 'Answer', 'History', 'Details', 'Status & History']);
  });

  it('is accepted by object_register in every context', async () => {
    const yaml = fs.readFileSync(path.join(FIXTURES, 'SpendApprovalAuditable.object.yaml'), 'utf8').replace('  name: SpendApprovalAuditable\n', '  name: RegisteredSpendApproval\n');
    const out = await register({ yaml } as never) as { status: string; contexts: Array<{ context: string; status: string }> };
    expect(out.status).toBe('created');
    expect(out.contexts.length).toBeGreaterThan(0);
    expect(out.contexts.filter(context => context.status !== 'ok')).toEqual([]);
  });
});

describe('a page that offers the buttons without the facts beside them is refused (settled 4.4)', () => {
  it.each([
    ['card', ['exactly what was shown', 'the level', 'the meaning']],
    ['timeline', ['exactly what was shown', 'the level', 'the meaning']],
    ['dashboard', ['exactly what was shown', 'the meaning']],
    ['landing', ['exactly what was shown', 'the level', 'the meaning']],
  ] as const)('design_compose refuses the Auditable copy\'s detail in the %s layout, naming what it leaves off', async (layout, facts) => {
    await expect(compose({ object: 'SpendApprovalAuditable', context: 'detail', layout, options: { transient: true } } as never))
      .rejects.toMatchObject({ opiCode: 'OODS-V221', details: { object: 'SpendApprovalAuditable', facts } });
  });

  it('code_generate refuses a hand-edited detail that moves one fact into a dialog, or into a panel of its tabs', async () => {
    const detail = await composed({ object: 'SpendApprovalAuditable', context: 'detail' });
    const moved = (into: (schema: UiSchema, row: UiElement) => void) => {
      const schema = structuredClone(detail);
      const facts = all(schema).find(node => node.id.endsWith('-approval-facts'))!;
      const row = facts.children!.find(child => shows(child) === 'shown')!;
      facts.children = facts.children!.filter(child => child !== row);
      into(schema, row);
      return schema;
    };
    await refused(moved((schema, row) => schema.screens[0]!.children!.push({ id: 'hand-dialog', component: 'Dialog', props: { title: 'What was shown' }, children: [row] } as UiElement)),
      'without showing exactly what was shown where the answer is given (exactly what was shown is in a dialog)');
    await refused(moved((schema, row) => all(schema).find(node => node.component === 'Tabs')!.children![1]!.children!.push(row)),
      'without showing exactly what was shown where the answer is given (exactly what was shown is in a tab panel the answer is not in)');
  });

  it('code_generate refuses the detail 0.22.0 composed, naming each fact in a tab panel the answer is not in; 0.23.0\'s composes and generates', async () => {
    const page = kept();
    expect(page.object).toBeUndefined();
    expect(all(page).filter(node => node.component === 'Tabs').map(node => node.children?.length)).toEqual([2]);
    await refused(page, EACH_IN_A_PANEL);
    await generates(await composed({ object: 'SpendApprovalAuditable', context: 'detail' }));
  });
});

describe('a plain Button is not an answer (settled 4.2)', () => {
  it('a hand-edited page with an Approve button that is no declared action generates as before; bound as one, it is refused', async () => {
    const page = kept();
    const root = page.screens[0]!;
    const { onApprove, onDecline, ...rest } = root.bindings as Record<string, string>;
    expect([onApprove, onDecline].every(Boolean)).toBe(true);
    root.bindings = rest;
    root.children!.unshift({ id: 'hand-approve', component: 'Button', props: { label: 'Approve' }, bindings: { onActivate: 'approveSpend' } } as UiElement);
    await generates(page);
    root.bindings = { ...rest, onApprove: onApprove! };
    await refused(page, EACH_IN_A_PANEL);
  });
});
