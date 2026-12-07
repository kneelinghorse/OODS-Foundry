/**
 * s255-m03 (settled 15a): a generated app's history names each edited field by the label its object declares, as
 * every screen does. Organization's generated store labelled plan_tier "Plan tier", so an edit read "Edited Plan tier"
 * on a page that calls it "Account tier" everywhere else. The store now reads each field's declared label, and a field
 * that declares none keeps the label made from its name. An id and the kept name beside it declare one label, so an edit
 * that changes both names that label once.
 */
import fieldLabels from '../fixtures/s256-state/field-labels.json';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { clearObjectCache } from '../../src/objects/object-loader.js';
import { vi } from 'vitest';

vi.setConfig({ testTimeout: 300_000 });

import { describe, expect, it } from 'vitest';
import { handle as compose } from '../../src/tools/design.compose.js';
import { handle as generate } from '../../src/tools/code.generate.js';
import type { UiSchema } from '../../src/schemas/generated.js';
import { runGeneratedStore } from '../product-reality/render-generated.js';

const NOW = '2026-11-27T12:00:00.000Z';

async function run(object: string, script: string): Promise<Record<string, any>> {
  const workflow = await compose({ object, context: 'workflow', options: { transient: true } } as never) as { status: string; schema: UiSchema; errors?: unknown };
  expect(workflow.status, JSON.stringify(workflow.errors)).toBe('ok');
  const result = await generate({ schema: workflow.schema, framework: 'react', profile: 'build' } as never) as { status: string; artifact: { files: Array<{ path: string; content: string }> }; errors?: unknown };
  expect(result.status, JSON.stringify(result.errors)).toBe('ok');
  return runGeneratedStore(result.artifact.files, `const s = store.createStore({ now: () => ${JSON.stringify(NOW)} });\n${script}`) as Record<string, any>;
}

describe('a generated history names a field as its screens do', () => {
  it('reads "Edited: Account tier" when Northwind Traders moves to enterprise, and keeps a name-made label where none is declared', async () => {
    const out = await run('Organization', `
const before = s.get('3f1c2a4e-5b6d-4e7f-8a9b-0c1d2e3f4a01');
const tier = s.update({ ...before, plan_tier: 'enterprise' });
const industry = s.update({ ...tier, industry: 'Retail trade' });
process.stdout.write(JSON.stringify({ labels: store.fieldLabels, tier, industry }));`);
    expect(out.labels.plan_tier).toBe('Account tier');
    expect(out.tier.state_history.at(-1)).toMatchObject({ title: 'Updated', reason: 'Edited: Account tier' });
    // Industry declares no label: its label is made from its name, as before.
    expect(out.labels.industry).toBe('Industry');
    expect(out.industry.state_history.at(-1).reason).toBe('Edited: Industry');
  });

  // s259-m03 (settled 3.10): Organization joins Task and Transaction, so its whole map is pinned, not two of its labels.
  it.each(['Task', 'Transaction', 'Organization'] as const)('%s keeps every shipped store label by content', async object => {
    const out = await run(object, 'process.stdout.write(JSON.stringify({ labels: store.fieldLabels }));');
    expect(out.labels).toEqual(fieldLabels[object]);
  });

  it('names the label an editable id and its kept name share once, when an edit changes both', async () => {
    const previous = process.env.OODS_OBJECTS_DIR;
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'oods-s256-labels-'));
    fs.copyFileSync(new URL('../fixtures/s256-state/EditableReference.object.yaml', import.meta.url), path.join(folder, 'EditableReference.object.yaml'));
    process.env.OODS_OBJECTS_DIR = folder;
    clearObjectCache();
    try {
      const out = await run('EditableReference', `
const before = s.get('ref1');
const moved = s.update({ ...before, contact_id: 'c2', contact_name: 'Person two' });
process.stdout.write(JSON.stringify({ labels: store.fieldLabels, moved }));`);
      expect([out.labels.contact_id, out.labels.contact_name]).toEqual(['Contact', 'Contact']);
      expect(out.moved.state_history.at(-1).reason).toBe('Edited: Contact');
    } finally {
      if (previous === undefined) delete process.env.OODS_OBJECTS_DIR;
      else process.env.OODS_OBJECTS_DIR = previous;
      clearObjectCache();
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });
});
