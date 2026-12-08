import { expect, it } from 'vitest';
import { resolveRelatedListRows, type RelatedList, type RelatedObject } from '../src/related-lists.js';

const order = { open: ['done'], done: [] };
const endedAt = '2026-11-09T10:00:00Z';
const subject = { name: 'Shipment', key: 'id', order, historyField: 'events' } satisfies RelatedObject;
const shipment = { id: 's_1', status: 'done', events: [{ to: 'done', at: endedAt }] };
const target = {
  name: 'Parcel', key: 'id', order, historyField: 'journey',
  records: [{
    id: 'p_1', shipment_id: 's_1', status: 'done',
    journey: [
      { title: 'Packed', to: 'open', shipment_id: 's_1', at: '2026-11-09T09:00:00Z' },
      { title: 'Delivered', to: 'done', shipment_id: 's_1', at: '2026-11-09T12:00:00Z' },
    ],
  }],
} satisfies RelatedObject;
const objects = { Parcel: target };
const list = { id: 'parcels', label: 'Parcels', sources: [{ from: 'Parcel', via: 'shipment_id', lines: true }] } satisfies RelatedList;

it('lists a bound-history target by its state at the bound-history subject’s end', () => {
  const resolved = resolveRelatedListRows({ ...list, finality: ['not_final'] }, subject, shipment, objects);
  expect(resolved.endedAt).toBe(endedAt);
  expect(resolved.rows).toMatchObject([{
    key: 'p_1', state: 'done', stateAtEnd: 'open', finalityAtEnd: 'not_final',
    lines: [{ title: 'Packed' }, { title: 'Delivered' }],
  }]);
});

it('reads the via role from the bound field and keeps only lines written after the subject ended', () => {
  const resolved = resolveRelatedListRows({
    ...list, afterEnd: true, sources: [{ from: 'Parcel', via: 'state_history[].shipment_id' }],
  }, subject, shipment, objects);
  expect(resolved.applies).toBe(true);
  expect(resolved.rows).toMatchObject([{ key: 'p_1', lines: [{ title: 'Delivered' }] }]);
});
