/**
 * s266-m01 (next step 1968): a page drawn from sample records states only what a sample recorded. In 0.26.0 a field that no
 * sample named was filled with its first choice, its default, 0 or No, so a task nobody cancelled read "Cancellation
 * requested", an order "Last event: Deleted" and an invoice "$0.00" refunded. A field some samples named read 0 or No where
 * another left it out. Now the record holds nothing for it. One value stands in: a required field that no sample names
 * holds the default its definition declares.
 * An object with no samples keeps its illustrative values (object-samples.s222).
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
import { handle as compose } from '../../src/tools/design.compose.js';
import { handle as generate } from '../../src/tools/code.generate.js';
import { clearObjectCache, loadObject } from '../../src/objects/object-loader.js';
import { clearTraitCache } from '../../src/objects/trait-loader.js';
import { composeObject } from '../../src/objects/trait-composer.js';
import { seedSchema } from '../../src/compose/workflow-assembler.js';
import { renderRecordBody } from '../../src/render/record-renderer.js';
import { seedPreviewModel } from '../../src/codegen/preview-model.js';
import { workflowSampleRecords } from '../../src/codegen/workflow-data-emitter.js';
import type { GeneratedArtifact } from '../../src/codegen/types.js';
import type { UiSchema } from '../../src/schemas/generated.js';
import { renderGenerated } from '../product-reality/render-generated.js';
import { typecheckWorkflow } from '../product-reality/workflow-typecheck.js';

const { JSDOM } = createRequire(import.meta.url)('jsdom') as { JSDOM: new (html: string) => { window: { document: Document } } };
const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const FIXTURE = fileURLToPath(new URL('../fixtures/s266-samples/ShopOrder.object.yaml', import.meta.url));
const RENDERERS = ['html', 'react', 'vue'] as const;
const documentOf = (html: string) => new JSDOM(html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<script[\s\S]*?<\/script>/g, '')).window.document;
const textOf = (node: Node): string => {
  const pieces: string[] = [];
  const visit = (current: Node) => { if (current.nodeType === 3) { if (current.textContent?.trim()) pieces.push(current.textContent.trim()); return; } current.childNodes.forEach(visit); };
  visit(node);
  return pieces.join(' ').replace(/\s+/g, ' ');
};

/** Every shipped trait but the chart traits and the examples, each with the traits it depends on. */
const TRAITS = (fs.readdirSync(path.join(ROOT, 'traits'), { recursive: true }) as string[])
  .filter(file => file.endsWith('.trait.yaml') && !/^(?:viz|examples)[\\/]/.test(file)).map(file => file.replace(/\.trait\.yaml$/, '').replaceAll('\\', '/')).sort();
const traitDocument = (id: string) => load(fs.readFileSync(path.join(ROOT, 'traits', `${id}.trait.yaml`), 'utf8')) as { trait: { name: string }; dependencies?: Array<string | { trait?: string; name?: string }> };
const objectFor = (id: string) => `Try${id.split('/').pop()}`;
const keyFor = (id: string) => `${objectFor(id).replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase()}_id`;

const previous = { objects: process.env.OODS_OBJECTS_DIR, store: process.env.MCP_SCHEMA_STORE_ROOT };
let home: string;

beforeAll(() => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'oods-s266-samples-'));
  const objects = path.join(home, 'objects');
  fs.mkdirSync(objects);
  fs.copyFileSync(FIXTURE, path.join(objects, 'ShopOrder.object.yaml'));
  for (const id of TRAITS) {
    const needs = (traitDocument(id).dependencies ?? []).map(entry => typeof entry === 'string' ? entry : entry.trait ?? entry.name ?? '')
      .map(name => TRAITS.find(other => other === name || traitDocument(other).trait.name === name.split('/').pop())).filter((name): name is string => Boolean(name));
    fs.writeFileSync(path.join(objects, `${objectFor(id)}.object.yaml`), dump({
      object: { name: objectFor(id), version: '1.0.0', domain: 'test', description: 'A record that names only its own facts.' },
      traits: [...new Set([...needs, id])].map(name => ({ name, ...(name === 'lifecycle/Stateful' ? { parameters: { states: ['open', 'packed', 'sent'], initialState: 'open' } } : {}) })),
      schema: { [keyFor(id)]: { type: 'string', required: true, description: 'Its id.' }, heading: { type: 'string', required: true, description: 'What it is called.' } },
      samples: ['a', 'b', 'c'].map(letter => ({ [keyFor(id)]: `r-${letter}`, heading: `Record ${letter}` })),
    }));
  }
  process.env.OODS_OBJECTS_DIR = objects;
  process.env.MCP_SCHEMA_STORE_ROOT = home;
  clearTraitCache(); clearObjectCache();
});

afterAll(() => {
  for (const [key, value] of [['OODS_OBJECTS_DIR', previous.objects], ['MCP_SCHEMA_STORE_ROOT', previous.store]] as const) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
  clearTraitCache(); clearObjectCache();
  fs.rmSync(home, { recursive: true, force: true });
});

async function composed(object: string, context: string): Promise<UiSchema> {
  const result = await compose({ object, context, options: { transient: true } } as never) as { status: string; schema: UiSchema; errors?: unknown };
  expect(result.status, `${object} ${context}: ${JSON.stringify(result.errors)}`).toBe('ok');
  return result.schema;
}
async function generated(schema: UiSchema, framework: string) {
  const result = await generate({ schema, framework, profile: 'build', options: { typescript: true } } as never) as { status: string; code: string; artifact: GeneratedArtifact; errors?: unknown };
  expect(result.status, `${framework}: ${JSON.stringify(result.errors)}`).toBe('ok');
  return result;
}
/** An object's page as its preview draws it, in each renderer. */
async function pages(object: string, context: string): Promise<Record<(typeof RENDERERS)[number], Document>> {
  const schema = await composed(object, context), workflowSchema = await seedSchema({ object } as never, compose as never);
  const model = seedPreviewModel({ schema, context, object, workflowSchema });
  const drawn = { html: documentOf(renderRecordBody(schema, { objectName: object, sampleModel: model } as never)) } as Record<(typeof RENDERERS)[number], Document>;
  for (const framework of ['react', 'vue'] as const) {
    const made = await generated(schema, framework);
    drawn[framework] = documentOf(renderGenerated(framework, made.code, model, made.artifact.actions.map(action => action.name)));
  }
  return drawn;
}
/** What the preview shows of an object's page, in each renderer: the words a person reads. */
async function words(object: string, context: string): Promise<Record<(typeof RENDERERS)[number], string>> {
  const drawn = await pages(object, context);
  return Object.fromEntries(RENDERERS.map(renderer => [renderer, textOf(drawn[renderer].body)])) as Record<(typeof RENDERERS)[number], string>;
}
/** What a form's field shows: a select's chosen option, a box ticked or not, or what is typed in. */
function shown(page: Document, label: string): string {
  const name = [...page.querySelectorAll('label')].find(entry => textOf(entry).replace(/\s*\*$/, '') === label)!;
  const control = (name.getAttribute('for') ? page.getElementById(name.getAttribute('for')!) : name.querySelector('input, select, textarea')) as HTMLInputElement | HTMLSelectElement;
  if (control.tagName === 'SELECT') return textOf((control as HTMLSelectElement).selectedOptions[0]!);
  if (control.getAttribute('role') === 'switch') return control.getAttribute('aria-checked') === 'true' ? 'ticked' : 'not ticked';
  return (control as HTMLInputElement).type === 'checkbox' ? (control as HTMLInputElement).checked ? 'ticked' : 'not ticked' : (control as HTMLInputElement).value;
}
/** Write a team's object whose samples are what a test needs. */
function write(name: string, traits: unknown[], schema: Record<string, unknown>, samples: Array<Record<string, unknown>>, more: Record<string, unknown> = {}): void {
  const key = `${name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase()}_id`;
  fs.writeFileSync(path.join(home, 'objects', `${name}.object.yaml`), dump({
    object: { name, version: '1.0.0', domain: 'test', description: 'A record that names only its own facts.' }, traits,
    schema: { [key]: { type: 'string', required: true, description: 'Its id.' }, title: { type: 'string', required: true, description: 'What it is called.' }, ...schema },
    semantics: { title: { semantic_type: 'text.label', token_mapping: 'tokenMap(identity.name.primary)' } },
    samples: samples.map((sample, index) => ({ [key]: `r_${index + 1}`, title: `Record ${index + 1}`, ...sample })), ...more,
  }));
  clearObjectCache();
}

describe('a sample record holds only what its sample names', () => {
  it('for every shipped trait: nothing a trait adds is filled in, but the declared default of a required field', async () => {
    expect(TRAITS.length).toBeGreaterThanOrEqual(30);
    let added = 0;
    for (const id of TRAITS) {
      const object = objectFor(id), own = [keyFor(id), 'heading'];
      const fields = composeObject(loadObject(object)).schema;
      const seed = (await seedSchema({ object } as never, compose as never))!;
      for (const record of workflowSampleRecords(seed)) for (const [name, value] of Object.entries(record)) {
        if (own.includes(name)) continue;
        added++;
        const entry = seed.objectSchema![name]!;
        const empty = value === undefined || value === null || value === '' || (typeof value === 'object' && Object.keys(value as object).length === 0);
        const declared = entry.required && entry.default !== undefined && JSON.stringify(value) === JSON.stringify(entry.default);
        expect(empty || declared || Boolean((fields[name] as { examples?: unknown[] } | undefined)?.examples?.length), `${id} ${name}: ${JSON.stringify(value)}`).toBe(true);
      }
    }
    // The traits add hundreds of fields, so the check above read something.
    expect(added).toBeGreaterThan(500);
  });

  it('where other samples name the field too: no 0, no No and no first choice for the ones that leave it out', async () => {
    const records = workflowSampleRecords((await seedSchema({ object: 'ShopOrder' } as never, compose as never))!);
    expect(records.map(record => [record.channel, record.item_count, record.gift, record.priority])).toEqual([['phone', 3, true, 'normal'], [undefined, undefined, undefined, 'normal'], [undefined, undefined, undefined, 'normal'], [undefined, undefined, undefined, 'normal']]);
  });
});

describe('the pages of an order whose samples name only its own facts', () => {
  // What 0.26.0's pages said of it: its first choice of event, cancellation code and channel, and the wrong priority.
  const MADE_UP = /Deleted|Cancellation requested|Customer request|Out of stock|Web shop|Urgent|Phone|\$0\.00/;

  it('state none of it, in HTML, React and Vue', async () => {
    for (const context of ['detail', 'card', 'timeline', 'inline']) {
      const page = await words('ShopOrder', context);
      for (const renderer of RENDERERS) {
        expect(page[renderer], `${renderer} ${context}`).toContain('Order 1043');
        expect(page[renderer], `${renderer} ${context}`).not.toMatch(MADE_UP);
      }
      if (context !== 'detail') continue;
      for (const renderer of RENDERERS) {
        expect(page[renderer], renderer).toMatch(/Channel Not recorded/);
        // Vue reads a yes or no it is not given as false: this said "Gift No" there.
        expect(page[renderer], renderer).toMatch(/Gift Not recorded/);
        // A required field that declares a default holds it, because the definition says every order does.
        expect(page[renderer], renderer).toMatch(/Priority Normal/);
      }
    }
  });

  it('keep the list\'s controls: it still filters by a choice that no sample names', async () => {
    const definition = load(fs.readFileSync(FIXTURE, 'utf8')) as { object: { name: string }; traits: unknown[]; samples: Array<Record<string, unknown>> };
    definition.object.name = 'PlainOrder';
    definition.traits = [];
    for (const sample of definition.samples) { delete sample.status; delete sample.channel; }
    fs.writeFileSync(path.join(home, 'objects', 'PlainOrder.object.yaml'), dump(definition));
    clearObjectCache();
    const html = (await generated(await composed('PlainOrder', 'list'), 'html')).code;
    const filter = documentOf(html).querySelector('select[data-oods-control="filter"]')!;
    expect(filter.getAttribute('data-oods-filter-field')).toBe('channel');
    expect([...filter.querySelectorAll('option')].map(option => option.getAttribute('value')).filter(Boolean)).toEqual(['web_shop', 'phone', 'counter']);
  });
});

describe('a form whose sample leaves a field out', () => {
  it('starts with nothing chosen, typed or ticked, in HTML, React and Vue', async () => {
    const form = await pages('ShopOrder', 'form');
    for (const renderer of RENDERERS) {
      // A select with nothing chosen shows its first option, "Web shop"; Vue started a number at 0; HTML ticked the box.
      expect(shown(form[renderer], 'Channel'), renderer).toBe('Not recorded');
      expect(shown(form[renderer], 'Item count'), renderer).toBe('');
      expect(shown(form[renderer], 'Gift'), renderer).toBe('not ticked');
      expect(shown(form[renderer], 'Priority'), renderer).toBe('Normal');
    }
  });

  it('says that a record holds no status, in the status picker too', async () => {
    write('Errand', [{ name: 'lifecycle/Stateful', parameters: { states: ['open', 'packed', 'sent'], initialState: 'open' } }], {}, [{ status: 'sent' }, {}, {}]);
    const form = await pages('Errand', 'form');
    for (const renderer of RENDERERS) {
      // It read "Open", the first state, in HTML and React, and stood empty in Vue.
      const picker = form[renderer].querySelector<HTMLSelectElement>('select[name="status"]')!;
      expect(textOf(picker.selectedOptions[0]!), renderer).toBe('Not recorded');
      expect([...picker.options].filter(option => !option.disabled).map(option => option.value), renderer).toEqual(['open', 'packed', 'sent']);
    }
    // The badges name it alike on every page. The HTML card's read "Not recorded" where the other pages' read "Unknown".
    for (const context of ['card', 'detail']) {
      const badges = Object.entries(await pages('Errand', context)).map(([renderer, page]) => [renderer, textOf(page.querySelector('[data-badge-status="unknown"], [data-status="unknown"]')!)]);
      expect(badges, context).toEqual(RENDERERS.map(renderer => [renderer, 'Unknown']));
    }
  });

  it('names no record it might point to', async () => {
    write('RefundNote', [], { subscription_id: { type: 'string', required: true, description: 'The subscription it is for.' } }, [{}, {}, {}],
      { relationships: [{ target: 'Subscription', via: 'subscription_id', cardinality: 'many-to-one', label: 'Subscription' }] });
    const form = await pages('RefundNote', 'form');
    for (const renderer of RENDERERS) {
      const picker = [...form[renderer].querySelectorAll('select')].find(select => select.querySelector('option[value^="sub_"]'))!;
      expect(picker.querySelectorAll('option[value^="sub_"]').length, renderer).toBeGreaterThan(1);
      expect(textOf(picker.selectedOptions[0]!), renderer).toBe('Not recorded');
    }
  });
});

describe('money a sample leaves out', () => {
  it('a payment nobody recorded has no amount, no currency and no status; its form starts empty', async () => {
    const detail = await words('TryBillable', 'detail'), form = await pages('TryBillable', 'form');
    for (const renderer of RENDERERS) {
      expect(detail[renderer], renderer).toContain('No amount · status not recorded');
      expect(detail[renderer], renderer).not.toMatch(/USD|pending|\$/);
      for (const label of ['Payment status', 'Payment method type']) expect(shown(form[renderer], label), `${renderer} ${label}`).toBe('Not recorded');
      expect(textOf(form[renderer].body), renderer).not.toMatch(/\bUSD\b/);
      expect([...form[renderer].querySelectorAll('input')].map(input => input.value).filter(value => value === '0'), renderer).toEqual([]);
    }
  });

  it('a price with no currency is not in dollars', async () => {
    write('PriceTag', [{ name: 'financial/Priceable' }], {}, [{ unit_amount_cents: 18900 }, { unit_amount_cents: 18900 }, { unit_amount_cents: 18900 }]);
    const detail = await words('PriceTag', 'detail'), card = await words('PriceTag', 'card');
    for (const renderer of RENDERERS) {
      expect(detail[renderer], renderer).toContain('Amount No currency');
      for (const page of [detail, card]) expect(page[renderer], renderer).not.toContain('$');
    }
  });
});

describe('money of a product that keeps no currency', () => {
  it('is not in dollars either, on any page', async () => {
    write('Fee', [{ name: 'financial/Billable', fieldBindings: { currency: null } }], {}, [{ amount: 4900, billing_interval: 'monthly', last_payment_at: '2026-10-01' }]);
    for (const context of ['detail', 'card', 'list', 'timeline']) {
      const page = await words('Fee', context);
      for (const renderer of RENDERERS) {
        // The timeline said so; the other three pages read "$49.00 · monthly".
        expect(page[renderer], `${renderer} ${context}`).toContain('No currency · monthly');
        expect(page[renderer], `${renderer} ${context}`).not.toMatch(/\$|USD/);
      }
    }
  });
});

describe('a cancellation or an archive that only one sample records', () => {
  it('is not on the page of a record that says nothing of it', async () => {
    write('Booking', [{ name: 'lifecycle/Stateful', parameters: { states: ['open', 'pending_cancellation', 'closed'], initialState: 'open' } }, { name: 'lifecycle/Cancellable' }, { name: 'lifecycle/Archivable' }], {},
      [{ status: 'pending_cancellation', cancel_at_period_end: true, cancellation_reason: 'Moved away', is_archived: false }, { status: 'open' }, { status: 'open' }, { status: 'open' }]);
    for (const context of ['detail', 'card']) {
      const page = await words('Booking', context);
      for (const renderer of RENDERERS) {
        expect(page[renderer], `${renderer} ${context}`).toContain('Record 3');
        expect(page[renderer], `${renderer} ${context}`).not.toMatch(/Cancellation Summary|Cancel at period end|Cancellation scheduled|Archive Summary|Archived/);
      }
      // Given no answer, the card's two badges would read "Cancellation" and "Archive" with nothing to back them.
      if (context === 'card') for (const renderer of RENDERERS) expect(page[renderer], renderer).not.toMatch(/Cancellation|Archive/);
    }
  });
});

describe('a generated app whose samples leave out a required field', () => {
  it('says which in its sample data, and builds in React and Vue', async () => {
    const schema = await composed('ShopOrder', 'workflow');
    for (const framework of ['react', 'vue']) {
      const app = (await generated(schema, framework)).artifact;
      const data = app.files.find(file => file.path === 'src/sample-data.ts')!.contents;
      const said = /^\/\/ Some samples leave out (.*), which every shop order must have\. Nothing is made up in their place: your own records supply them\.$/m.exec(data);
      expect(said?.[1], framework).toContain('Channel');
      expect(said?.[1], framework).not.toContain('Priority');
      const built = typecheckWorkflow(app);
      expect(built.status, `${framework}: ${String(built.stdout)}${String(built.stderr)}`).toBe(0);
    }
  });

  // The second read of 0.26.1: only the whole app's sample was read as its type, so an app of one screen failed its type check.
  it('says which in an app of one screen too, and builds', async () => {
    write('SmallDue', [{ name: 'financial/Billable' }], { seats: { type: 'number', required: true, description: 'How many seats.' }, renewed: { type: 'boolean', required: true, description: 'Whether it renews.' } },
      [{ currency: 'USD', amount: 5900 }, { currency: 'USD', amount: 4900, seats: 3, renewed: true }]);
    const screen = async (object: string, context: string, framework: string) => {
      const made = await generate({ schema: await composed(object, context), framework, profile: 'build', options: { typescript: true, output: 'application' } } as never) as { status: string; artifact: GeneratedArtifact; errors?: unknown };
      expect(made.status, `${object} ${context} ${framework}: ${JSON.stringify(made.errors)}`).toBe('ok');
      return made.artifact;
    };
    for (const context of ['detail', 'list']) for (const framework of ['react', 'vue']) {
      const app = await screen('SmallDue', context, framework);
      const source = app.files.find(file => /^src\/App\./.test(file.path))!.contents;
      const said = /^\/\/ The sample leaves out required fields: (.*)\. Nothing is made up in their place: your own records supply them\.$/m.exec(source);
      expect(said?.[1]?.split(', ').sort(), `${context} ${framework}`).toEqual(['Billing interval', 'Renewed', 'Seats']);
      const built = typecheckWorkflow(app);
      expect(built.status, `${context} ${framework}: ${String(built.stdout)}${String(built.stderr)}`).toBe(0);
    }
    // A removed memory's words are in its sample; its page hides them, which is not the sample leaving them out.
    write('KeptMemo', [{ name: 'core/Remembered', fieldBindings: { words: 'memo_text', removed_at: 'gone_at' } }, { name: 'lifecycle/Stateful', parameters: { states: ['active', 'deleted'], initialState: 'active' } }, { name: 'lifecycle/Timestampable', parameters: { recordedEvents: ['made', 'removed'] } }],
      { memo_text: { type: 'string', required: true, description: 'What it says.' }, gone_at: { type: 'datetime', required: false, description: 'When it was removed.' } },
      [{ status: 'deleted', gone_at: '2026-11-05T08:00:00Z', about_id: 'p_1', about_name: 'Ada Berg', memo_text: 'HIDDENWORDS', created_at: '2026-11-01T08:00:00Z', updated_at: '2026-11-02T08:00:00Z' }]);
    for (const context of ['detail', 'list']) for (const framework of ['react', 'vue']) {
      const app = await screen('KeptMemo', context, framework);
      const source = app.files.find(file => /^src\/App\./.test(file.path))!.contents;
      expect(source, `${context} ${framework}`).not.toMatch(/HIDDENWORDS|The sample leaves out[^\n]*Memo text/);
      const built = typecheckWorkflow(app);
      expect(built.status, `${context} ${framework}: ${String(built.stdout)}${String(built.stderr)}`).toBe(0);
    }
    const complete = (await screen('Plan', 'detail', 'react')).files.find(file => file.path === 'src/App.tsx')!.contents;
    expect(complete).toContain("const model: Omit<React.ComponentProps<typeof GeneratedUI>, 'actions'> = {");
    expect(complete).not.toMatch(/as unknown as|The sample leaves out/);
  });

  it('says nothing of the kind where an object has no samples: its values are filled in', async () => {
    fs.writeFileSync(path.join(home, 'objects', 'BarePeg.object.yaml'), dump({
      object: { name: 'BarePeg', version: '1.0.0', domain: 'test', description: 'A record with no samples.' }, traits: [],
      schema: { bare_peg_id: { type: 'string', required: true, description: 'Its id.' }, name: { type: 'string', required: true, description: 'What it is called.' }, seats: { type: 'number', required: true, description: 'How many seats.' } },
    }));
    clearObjectCache();
    const data = (await generated(await composed('BarePeg', 'workflow'), 'react')).artifact.files.find(file => file.path === 'src/sample-data.ts')!.contents;
    expect(data).toContain('export const sampleData: DomainRecord[] = [');
    expect(data).not.toContain('leave out');
  });

  it('no shipped object leaves one out, so its form can be saved as it opens and its data carries no such line', async () => {
    const shipped = ['objects', 'domains'].flatMap(folder => (fs.readdirSync(path.join(ROOT, folder), { recursive: true }) as string[]).filter(file => file.endsWith('.object.yaml')).map(file => path.join(ROOT, folder, file)))
      .map(file => load(fs.readFileSync(file, 'utf8')) as { object: { name: string }; samples?: unknown[] }).filter(definition => definition.samples?.length);
    expect(shipped.length).toBeGreaterThanOrEqual(17);
    for (const { object, samples } of shipped) {
      const seed = (await seedSchema({ object: object.name } as never, compose as never))!, records = workflowSampleRecords(seed);
      expect(records, object.name).toHaveLength(samples!.length);
      for (const [field, entry] of Object.entries(seed.objectSchema!)) if (entry.required && !entry.unavailable) {
        expect(records.filter(record => record[field] === undefined || record[field] === ''), `${object.name} ${field}`).toEqual([]);
      }
    }
    const app = (await generated(await composed('Plan', 'workflow'), 'react')).artifact;
    const data = app.files.find(file => file.path === 'src/sample-data.ts')!.contents;
    expect(data).toContain('export const sampleData: DomainRecord[] = [');
    expect(data).not.toContain('Some samples leave out');
  });
});

describe('the shipped pages that stated an amount nobody recorded', () => {
  it('an invoice no one refunded, and a plan with no projected overage, say no amount', async () => {
    const invoice = await words('Invoice', 'detail'), plan = await words('Plan', 'detail');
    for (const renderer of RENDERERS) {
      expect(invoice[renderer], renderer).toMatch(/Total refunded No amount/);
      expect(invoice[renderer], renderer).toMatch(/Credit memo balance No amount/);
      expect(plan[renderer], renderer).toMatch(/Projected overage No amount/);
      // A 0 that a sample records is still said: this invoice has no tax and no discount.
      expect(invoice[renderer], renderer).toMatch(/Tax \$0\.00 Discount \$0\.00/);
    }
  });
});
