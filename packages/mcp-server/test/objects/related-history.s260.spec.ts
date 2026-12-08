import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { dump, load } from 'js-yaml';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { relatedAppData, resolveRelatedLists } from '../../src/compose/related-records.js';
import { loadObject } from '../../src/objects/object-loader.js';
import { handle as register, reloadDefinitions } from '../../src/tools/object.register.js';
import type { RelatedList } from '../../src/objects/types.js';

const parcel = fs.readFileSync(new URL('../fixtures/s259-names/Parcel.object.yaml', import.meta.url), 'utf8')
  .replace('  - name: lifecycle/Archivable\n', '  - name: lifecycle/Archivable\n    parameters: { restoreWindowDays: 30 }\n')
  .replace(/^  history: \{/m, '  courier_id: { type: string, required: false, description: The courier carrying the parcel. }\n  history: {')
  .replace(/^(  - parcel_id: .*\n)/gm, '$1    courier_id: cr_1\n')
  .replaceAll('reason: Collected by the courier }', 'reason: Collected by the courier, actor_id: cr_1 }');
const byHistory = { from: 'Parcel', via: 'state_history[].actor_id' };
const byCourier = { from: 'Parcel', via: 'courier_id' };
const lists: RelatedList[] = [
  { id: 'plain', label: 'Parcels it carries', sources: [byCourier] },
  { id: 'handled', label: 'Parcels it handled', sources: [byHistory] },
  { id: 'carrying', label: 'Parcels and their histories', sources: [{ ...byCourier, lines: true }] },
  { id: 'on-the-way', label: 'Parcels in transit at the end', endedAt: { field: 'ended_at', noun: 'route' },
    finality: ['not_final'], sources: [byCourier] },
];
const courier = {
  object: { name: 'Courier', version: '1.0.0', domain: 'test', description: 'A courier who carries parcels.' },
  schema: {
    courier_id: { type: 'string', required: true, description: 'The courier’s own id.' },
    name: { type: 'string', required: true, description: 'The courier’s name.' },
    ended_at: { type: 'datetime', required: false, description: 'When the route ended.' },
  },
  samples: [{ courier_id: 'cr_1', name: 'Rapid Couriers', ended_at: '2026-11-09T10:00:00Z' }],
  metadata: { supportedContexts: ['list', 'detail'], relatedLists: lists },
};
let home: string;

beforeAll(async () => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), 's260-history-'));
  vi.stubEnv('OODS_OBJECTS_DIR', path.join(home, 'objects'));
  vi.stubEnv('MCP_SCHEMA_STORE_ROOT', path.join(home, 'store'));
  reloadDefinitions();
  await expect(register({ yaml: parcel })).resolves.toMatchObject({ status: 'created' });
}, 30_000);

afterAll(() => {
  vi.unstubAllEnvs();
  reloadDefinitions();
  fs.rmSync(home, { force: true, recursive: true });
});

it('registers both history-list declarations and reads the target’s last state at the end', async () => {
  await expect(register({ yaml: dump(courier) })).resolves.toMatchObject({ status: 'created' });
  const lists = Object.fromEntries(resolveRelatedLists('Courier', courier.samples[0]!).map(list => [list.id, list]));
  expect(lists.handled!.rows.map(row => row.key)).toEqual(['pc_2', 'pc_3', 'pc_4', 'pc_5']);
  expect(lists.handled!.rows.find(row => row.key === 'pc_3')?.lines).toMatchObject([{ title: 'In transit' }]);
  expect(lists.carrying!.rows.find(row => row.key === 'pc_3')?.lines).toMatchObject([{ title: 'In transit' }, { title: 'On hold' }]);
  expect(lists['on-the-way']!.rows.map(row => [row.key, row.stateAtEnd, row.state])).toEqual([
    ['pc_2', 'in_transit', 'in_transit'], ['pc_3', 'on_hold', 'on_hold'], ['pc_4', 'in_transit', 'delivered'],
  ]);
  const target = relatedAppData('Courier')?.objects.Parcel;
  expect(target?.historyField).toBe('history');
  expect(target?.records?.find(record => record.parcel_id === 'pc_3')?.history).toHaveLength(2);
});

it('carries a target’s history binding even in the generated app data for a plain list', async () => {
  const metadata = { ...courier.metadata, relatedLists: [lists[0]] };
  await register({ yaml: dump({ ...courier, metadata }), overwrite: true });
  expect(relatedAppData('Courier')?.objects.Parcel).toMatchObject({ historyField: 'history' });
});

it('uses the bound history to read when the subject itself ended', async () => {
  const definition = load(parcel) as { samples: Record<string, unknown>[] };
  const yaml = dump({ ...definition, metadata: { relatedLists: [{
    id: 'after-delivery', label: 'Lines after delivery', afterEnd: true,
    sources: [{ from: 'Parcel', via: 'courier_id', key: 'courier_id', lines: true }],
  }] } });
  await register({ yaml, overwrite: true });
  const record = loadObject('Parcel').samples!.find(sample => sample.parcel_id === 'pc_4')!;
  expect(resolveRelatedLists('Parcel', record)[0]).toMatchObject({
    applies: true, endedAt: '2026-11-10T13:05:00Z', rows: expect.arrayContaining([expect.objectContaining({ key: 'pc_4' })]),
  });
});
