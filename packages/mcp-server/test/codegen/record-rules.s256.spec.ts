import { beforeAll, describe, expect, it } from 'vitest';
import { historyAttribution, recordCollectionEvents } from '@oods/component-contracts';
import { handle as compose } from '../../src/tools/design.compose.js';
import { handle as generate } from '../../src/tools/code.generate.js';
import { seedPreviewModel, schemaNodes } from '../../src/codegen/preview-model.js';
import { renderSeed } from '../../src/codegen/render-seed.js';
import { renderRecordBody } from '../../src/render/record-renderer.js';
import { loadObject } from '../../src/objects/object-loader.js';
import { snakeToCamel } from '../../src/codegen/binding-utils.js';
import type { UiSchema } from '../../src/schemas/generated.js';
import { renderGenerated, renderGeneratedModels } from '../product-reality/render-generated.js';

const FRAMEWORKS = ['html', 'react', 'vue'] as const;
const RUNTIME = ['react', 'vue'] as const;
const APPROVAL_OMISSIONS = /without showing exactly what was shown/;
const generateOf = (schema: UiSchema, framework: (typeof FRAMEWORKS)[number] = 'react') =>
  generate({ schema, framework, profile: 'build', options: { typescript: true, styling: 'tokens' } });
async function composed(object: string, context: string) {
  const result = await compose({ object, context, options: { transient: true } } as never);
  expect(result.status, JSON.stringify(result.errors)).toBe('ok');
  return result.schema;
}
const deny = (out: Awaited<ReturnType<typeof generate>>, code: string, message: RegExp) => {
  expect(out.status).toBe('error');
  expect(out.errors?.[0]).toMatchObject({ code, message: expect.stringMatching(message) });
  expect(out.artifact).toBeUndefined();
};

describe('code_generate applies record rules to named, registered objects', () => {
  it('refuses a hand-edited Approval answer missing exactly what was shown', async () => {
    const schema = await composed('Approval', 'form');
    for (const node of schemaNodes(schema)) {
      node.children = node.children?.filter(child => child.props?.field !== 'shown');
    }
    for (const framework of FRAMEWORKS) deny(await generateOf(schema, framework), 'OODS-V221', APPROVAL_OMISSIONS);
    // s259-m01 (settled 1.10): the description keeps the object compose named, so a renamed root, and then a retitled one,
    // is still held to the rule. With the reference removed, each names no object and generates as in 0.22.0.
    schema.screens[0]!.id = 'custom-response';
    for (const framework of FRAMEWORKS) deny(await generateOf(schema, framework), 'OODS-V221', APPROVAL_OMISSIONS);
    const renamed = structuredClone(schema);
    delete renamed.object;
    expect((await generateOf(renamed)).status).toBe('ok');
    schema.screens[0]!.meta = { label: 'Custom response' };
    for (const framework of FRAMEWORKS) deny(await generateOf(schema, framework), 'OODS-V221', APPROVAL_OMISSIONS);
    delete schema.object;
    expect((await generateOf(schema)).status).toBe('ok');
  });

  it('refuses a control on Covers, a displayed Grant fact', async () => {
    const schema = await composed('Grant', 'form');
    schema.screens[0]!.children!.push({ id: 'edit-covers', component: 'Input', props: { field: 'scope' } });
    for (const framework of FRAMEWORKS) deny(await generateOf(schema, framework), 'OODS-V223', /edits Covers, a fact its form shows and never edits/);
  });

  it('refuses an assessment result in a banner that would claim a verdict colour', async () => {
    const schema = await composed('Finding', 'detail');
    schema.screens[0]!.children!.push({ id: 'result-banner', component: 'Banner', props: { field: 'result_state', tone: 'critical' } });
    for (const framework of FRAMEWORKS) deny(await generateOf(schema, framework), 'OODS-V211', /cannot be held to the result family/);
  });

  it('uses the lifecycle table for a bound Grant badge without a domain, and leaves the input alone', async () => {
    const schema = await composed('Grant', 'detail');
    const badge = { id: 'grant-domain-less-badge', component: 'StatusBadge', props: { field: 'status' } };
    schema.screens[0]!.children!.push(badge);
    for (const framework of RUNTIME) {
      const out = await generateOf(schema, framework);
      expect(out.status, JSON.stringify(out.errors)).toBe('ok');
      const html = renderGenerated(framework, out.code, seedPreviewModel({ schema, context: 'detail', object: 'Grant', established: { status: 'active' } }), out.artifact!.actions.map(action => action.name));
      expect(html).toContain('title="Active."');
      expect(html).not.toContain('Subscription is paid');
    }
    expect(badge.props).not.toHaveProperty('domain');
  });

  it('keeps its existing checks for a workflow naming an unregistered object', async () => {
    const schema = await composed('Article', 'workflow');
    schema.workflow!.object = 'UnregisteredTeamObject';
    const out = await generateOf(schema);
    expect(out.status, JSON.stringify(out.errors)).toBe('ok');
    expect(out.artifact!.files.some(file => file.path === 'src/store.ts')).toBe(true);
  });

  it('hides a hand-written binding to a memory’s words if the state or removal time says it was removed', async () => {
    const schema = {
      version: '2026.02',
      screens: [{ id: 'screen-detail-1', component: 'Stack', meta: { label: 'Memory' }, children: [
        { id: 'our-memory-words', component: 'Text', props: { field: 'words' } },
      ] }],
      objectSchema: { words: { type: 'string', required: false } },
    } as UiSchema;
    const leaked = 'These words are offered by the data source';
    for (const framework of RUNTIME) {
      const output = await generateOf(schema, framework);
      expect(output.status, JSON.stringify(output.errors)).toBe('ok');
      const models = [
        { status: 'removed', words: leaked },
        { status: 'active', words: leaked, removedAt: '2026-11-28T03:00:00Z' },
        { status: 'active', words: leaked },
      ];
      const pages = renderGeneratedModels(framework, output.code, models);
      expect(pages[0]).not.toContain(leaked);
      expect(pages[1]).not.toContain(leaked);
      expect(pages[2]).toContain(leaked);
    }
    const seeded = structuredClone(schema);
    let removed = false;
    for (let seed = 0; seed < 32; seed++) {
      seeded.seed = String(seed);
      if ((await renderSeed(seeded)).record.status === 'removed') { removed = true; break; }
    }
    expect(removed).toBe(true);
    const html = await generateOf(seeded, 'html');
    expect(html.status, JSON.stringify(html.errors)).toBe('ok');
    expect(html.code).not.toContain('our-memory-words');
  });
});

describe('a standalone detail offers Delete and Cancel only where the record allows them', () => {
  const editable = ['Approval', 'Task', 'Subscription', 'Transaction'] as const;
  const kept = ['Grant', 'Closure', 'Memory'] as const;
  const finals: Record<(typeof editable)[number], string[]> = {
    Approval: ['declined', 'out_of_date', 'taken_back', 'expired', 'withdrawn', 'not_needed', 'used'],
    Task: ['finished', 'failed', 'cancelled', 'declined', 'handed_over'],
    Subscription: ['terminated'],
    Transaction: ['refunded', 'cancelled'],
  };
  const schemaByObject = new Map<string, UiSchema>();
  beforeAll(async () => {
    for (const object of [...editable, ...kept]) schemaByObject.set(object, await composed(object, 'detail'));
  }, 90_000);
  it.each([...editable, ...kept])('%s agrees across HTML, React and Vue for every authored record', async object => {
    const schema = schemaByObject.get(object)!;
    const samples = loadObject(object).samples!;
    const models = samples.map(sample => seedPreviewModel({ schema, context: 'detail', object,
      established: Object.fromEntries(Object.keys(schema.objectSchema ?? {}).map(field => [snakeToCamel(field), sample[field] ?? null])),
    }));
    const expectedDelete = samples.map(sample => Object.hasOwn(finals, object)
      && !finals[object as (typeof editable)[number]].includes(String(sample.status)));
    const pages: string[][] = [models.map(sampleModel => renderRecordBody(schema, { objectName: object, sampleModel } as never))];
    for (const framework of RUNTIME) {
      const out = await generateOf(schema, framework);
      expect(out.status, JSON.stringify(out.errors)).toBe('ok');
      pages.push(renderGeneratedModels(framework, out.code, models, out.artifact!.actions.map(action => action.name)));
    }
    pages.forEach((batch, index) => {
      batch.forEach((page, row) => {
        expect(page.includes('data-oods-action="handleDelete"'), `${object}/${FRAMEWORKS[index]}/${samples[row]!.status}`).toBe(expectedDelete[row]);
        if (object === 'Subscription' || object === 'Transaction') {
          expect(page.includes('data-oods-action="handleCancel"'), String(samples[row]!.status))
            .toBe(samples[row]!.status === (object === 'Subscription' ? 'active' : 'pending'));
        }
      });
    });
  });
});

describe('history names the missing grant on a line for another party', () => {
  const unsigned = { actor_name: 'Billing Agent', actor_kind: 'agent', on_behalf_of_name: 'Tidewater Co-op' };
  const phrase = 'Billing Agent for Tidewater Co-op · no grant named';
  it('says so only when an agent acts for a different party without a recorded grant or approver', () => {
    expect(historyAttribution(unsigned)?.text).toBe(phrase);
    expect(historyAttribution({ ...unsigned, actor_kind: 'person' })?.text).toBe('Billing Agent for Tidewater Co-op');
    for (const known of [{ grant_name: 'Billing help' }, { grant_id: 'billing-grant' }, { approved_by_name: 'Ruth' }, { approval_id: 'approval-1' }]) {
      expect(historyAttribution({ ...unsigned, ...known })?.text).not.toContain('no grant named');
    }
    expect(historyAttribution({ ...unsigned, on_behalf_of_name: 'Billing Agent' })?.text).toBe('Billing Agent');
  });

  it('prints the gap and a named grant in the timeline in all three renderers', async () => {
    const schema = await composed('Subscription', 'timeline');
    const model = seedPreviewModel({ schema, context: 'timeline', object: 'Subscription' });
    const line = { title: 'Updated', at: '2026-11-28T12:00:00Z', to: 'active', reason: 'Edited: Plan name', ...unsigned };
    const events = recordCollectionEvents({
      state_history: [line, { ...line, grant_name: 'Tidewater invoices and payments' }],
    }, { historyField: 'state_history' });
    const sampleModel = { ...model, events };
    const pages = [renderRecordBody(schema, { objectName: 'Subscription', sampleModel } as never)];
    for (const framework of RUNTIME) {
      const out = await generateOf(schema, framework);
      expect(out.status, JSON.stringify(out.errors)).toBe('ok');
      pages.push(renderGenerated(framework, out.code, sampleModel, out.artifact!.actions.map(action => action.name)));
    }
    for (const page of pages) {
      expect(page).toContain(phrase);
      expect(page).toContain('Billing Agent for Tidewater Co-op · grant: Tidewater invoices and payments');
    }
  });
});
