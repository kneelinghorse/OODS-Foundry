/**
 * s266-m01 (next step 1968): one reader for a history line. Each page kept its own list of names for a line's time and
 * states, so the timeline and the related lists left out every line dated by `timestamp`, the name Stateful documented, and
 * the timeline left out every line with no date or no state, all of which the detail page showed. The same file holds what
 * a page may be sent of a record: not what a line keeps for the product, nor what a removed memory's pages hide.
 */
import { describe, expect, it } from 'vitest';
import { auditSummary, chronologicalEvents, historyLineForPages, historyLineTime, recordCollectionEvents, recordForPages, recordMatchesSearch, relatedEndedAt, relatedStateAt, resolveRelatedListRows, traitEventRows } from '../src/index.js';

const titles = (events: Array<{ title: string }>) => events.map(event => event.title);

describe('a history line\'s time', () => {
  it('is read under each name a line may use, `at` first', () => {
    for (const key of ['at', 'transitioned_at', 'timestamp', 'datetime', 'time', 'createdAt', 'updatedAt']) expect(historyLineTime({ [key]: '2026-10-05T14:00:00Z' }), key).toBe('2026-10-05T14:00:00Z');
    expect(historyLineTime({ timestamp: '2026-10-06T00:00:00Z', at: '2026-10-05T14:00:00Z' })).toBe('2026-10-05T14:00:00Z');
    expect(historyLineTime({ at: 'last week', timestamp: '2026-10-06T00:00:00Z' })).toBe('2026-10-06T00:00:00Z');
    expect(historyLineTime({ at: new Date('2026-10-05T14:00:00Z') })).toBe('2026-10-05T14:00:00.000Z');
  });

  it('is not guessed: no time, an unreadable one and a bare number give none', () => {
    for (const line of [undefined, {}, { at: null }, { at: '' }, { at: 'last week' }, { at: 1_791_000_000 }, { timestamp: 1_791_000_000_000 }, { at: new Date(Number.NaN) }]) expect(historyLineTime(line as never)).toBeUndefined();
  });
});

describe('the timeline shows every line of the history', () => {
  it('shows a line dated by any name, one with no date, one with no state and one that is only words', () => {
    const events = chronologicalEvents(recordCollectionEvents({ state_history: [
      { title: 'Asked', to: 'open', timestamp: '2026-10-01T09:00:00Z', reason: 'Ruth asked for it' },
      { title: 'Reason added later', reason: 'Worked out from the payment' },
      { title: 'Answered', to: 'done', at: '2026-10-03T09:00:00Z', reason: 'Done' },
      { event: 'invoice_paid', transitioned_at: '2026-10-02T09:00:00Z', message: 'Bank transfer' },
      { status: 'on_hold', time: '2026-10-04T09:00:00Z' },
      'Imported from the old system',
      null,
    ] }));
    expect(events.map(event => [event.title, event.at, event.description])).toEqual([
      ['Asked', '2026-10-01T09:00:00Z', 'Ruth asked for it'],
      ['Reason added later', '', 'Worked out from the payment'],
      ['Invoice Paid', '2026-10-02T09:00:00Z', 'Bank transfer'],
      ['Answered', '2026-10-03T09:00:00Z', 'Done'],
      ['On hold', '2026-10-04T09:00:00Z', ''],
      ['Imported from the old system', '', ''],
    ]);
  });

  it('keeps an undated line after the line before it, and gives the same order when run on its own result', () => {
    const line = (title: string, at = '') => ({ id: title, title, at, description: '', kind: 'state' as const });
    const once = chronologicalEvents([line('first, undated'), line('third', '2026-10-03'), line('after the third'), line('second', '2026-10-02'), line('after the second', 'not a date')]);
    expect(titles(once)).toEqual(['first, undated', 'second', 'after the second', 'third', 'after the third']);
    expect(chronologicalEvents(once)).toEqual(once);
  });

  it('keeps an undated line between the lines it was written between when the log is kept newest first', () => {
    const newest = { state_history: [
      { title: 'Told yesterday' },
      { title: 'Closed', to: 'closed', at: '2026-11-04' },
      { title: 'Called back', to: 'waiting', reason: 'No time was written down' },
      { title: 'Waiting', to: 'waiting', at: '2026-11-02' },
      { title: 'Asked again', at: '2026-11-02' },
      { title: 'Opened', to: 'open', at: '2026-11-01' },
      { title: 'Found in the old system' },
    ] };
    const order = ['Found in the old system', 'Opened', 'Asked again', 'Waiting', 'Called back', 'Closed', 'Told yesterday'];
    expect(titles(recordCollectionEvents(newest))).toEqual(order);
    expect(titles(chronologicalEvents(recordCollectionEvents(newest)))).toEqual(order);
    // The same log kept oldest first reads the same, and one in no order at all is taken as it is written.
    expect(titles(recordCollectionEvents({ state_history: [...newest.state_history].reverse() }))).toEqual(order);
    expect(titles(recordCollectionEvents({ state_history: [{ title: 'b', at: '2026-11-02' }, { title: 'after b' }, { title: 'c', at: '2026-11-03' }, { title: 'a', at: '2026-11-01' }] }))).toEqual(['a', 'b', 'after b', 'c']);
  });

  it('never leaves a line nameless, nor drops the words of one that names a state', () => {
    const at = '2026-10-01T09:00:00Z';
    const events = recordCollectionEvents({ state_history: [
      { title: '', to: 'on_hold', reason: '', message: 'Waiting for the part', at },
      { title: '', event: 'part_arrived', at },
      { label: 'Handed to the night shift', to: 'open', detail: 'Ada has the keys', at },
      { title: '', at },
    ] });
    expect(events.map(event => [event.title, event.description])).toEqual([
      ['On hold', 'Waiting for the part'], ['Part Arrived', ''], ['Handed to the night shift', 'Ada has the keys'], ['Event', ''],
    ]);
  });

  it('still leaves out a payment with no date, whose date is what says it was made or is due', () => {
    const record = { state_history: [{ title: 'Started', to: 'active', at: '2026-10-01' }], last_payment_at: '', next_payment_at: '2026-11-01' };
    const events = chronologicalEvents(recordCollectionEvents(record, { payments: [{ field: 'last_payment_at', title: 'Last payment' }, { field: 'next_payment_at', title: 'Next payment' }] }));
    expect(titles(events)).toEqual(['Started', 'Next payment']);
  });

  it('keeps when the record was created and last changed around lines that give no date', () => {
    const events = chronologicalEvents(recordCollectionEvents({ created_at: '2026-10-01', last_event: 'renamed', last_event_at: '2026-10-05', state_history: [{ title: 'Told by phone', reason: 'No date kept' }] }));
    expect(titles(events)).toEqual(['Created', 'Told by phone', 'Renamed']);
    // A dated line is still the record's history on its own: nothing is added beside it.
    expect(titles(recordCollectionEvents({ created_at: '2026-10-01', last_event: 'renamed', last_event_at: '2026-10-05', state_history: [{ title: 'Told by phone', timestamp: '2026-10-02' }] }))).toEqual(['Told by phone']);
  });
});

describe('the other readers of a line agree with the timeline', () => {
  const order = { open: ['done'], done: [] };
  const line = { title: 'Finished', from: 'open', to: 'done', timestamp: '2026-10-03T09:00:00Z', grant_id: 'g1', reason: 'All paid' };

  it('a related list shows a line dated by `timestamp`, and reads a record\'s state and end from it', () => {
    const record = { task_id: 't1', name: 'Collect the payment', status: 'done', state_history: [{ to: 'open', timestamp: '2026-10-01T09:00:00Z' }, line] };
    expect(relatedStateAt(record, Date.parse('2026-10-02'))).toBe('open');
    expect(relatedEndedAt(record, order)).toBe('2026-10-03T09:00:00Z');
    const task = { name: 'Task', key: 'task_id', titleField: 'name', order, noun: { one: 'task', other: 'tasks' }, records: [record] };
    const grant = { name: 'Grant', key: 'grant_id', titleField: 'name', order: { active: ['ended'], ended: [] }, noun: { one: 'grant', other: 'grants' }, records: [] };
    const subject = { grant_id: 'g1', name: 'Payments', status: 'ended', state_history: [{ to: 'ended', timestamp: '2026-10-02T00:00:00Z' }] };
    for (const afterEnd of [false, true]) {
      const list = resolveRelatedListRows({ id: 'recorded', label: 'Recorded under it', ...(afterEnd ? { afterEnd } : {}), sources: [{ from: 'Task', via: 'state_history[].grant_id' }] } as never, grant as never, subject, { Task: task, Grant: grant } as never);
      expect(list.rows.map(row => [row.title, row.lines?.map(entry => entry.at)]), `afterEnd ${afterEnd}`).toEqual([['Collect the payment', ['2026-10-03T09:00:00Z']]]);
    }
  });

  it('the state-transition card and the audit summary date it too', () => {
    expect(traitEventRows('transition', { history: [line] })[0]).toMatchObject({ at: '2026-10-03T09:00:00Z' });
    expect(auditSummary({ auditLog: [{ ...line, actor_id: 'usr_1' }] })).toMatchObject({ at: '2026-10-03T09:00:00Z', actor: 'usr_1' });
  });
});

describe('what a page is sent of a record', () => {
  const line = { title: 'Approved', from: null, to: 'approved', at: '2026-10-05', reason: 'Within the limit', actor_id: 'usr_1', actor_name: 'Ruth Adeyemi', grant_id: 'g1', grant_name: 'Payments', transition_metadata: { source: 'overheard' }, metadata: { ticket: 'T-9' }, risk_note: 'watch this account' };
  const removed = { fields: ['words', 'persons_statement'], state: 'status', states: ['removed', 'forgotten'], at: 'removed_at' };

  it('of a history line, what pages print and the ids beside it, never the product\'s own context', () => {
    const own = ['transition_metadata', 'metadata', 'risk_note'];
    expect(historyLineForPages(line)).toEqual(Object.fromEntries(Object.entries(line).filter(([key]) => !own.includes(key))));
    expect(historyLineForPages('Imported')).toBe('Imported');
    expect(historyLineForPages(null)).toBeNull();
  });

  // The second read of 0.26.1: a line's `actor: { name, email }` was sent whole, though no page prints a record or a list.
  it('nor a record or a list kept under a name pages read, though a date is kept', () => {
    const at = new Date('2026-10-05T14:00:00Z');
    const audited = { to: 'approved', at, actor: { name: 'Ruth Adeyemi', email: 'overheard' }, reason: { text: 'T-9' }, detail: ['watch this account'], from: null, actor_id: 7 };
    expect(historyLineForPages(audited)).toEqual({ to: 'approved', at, from: null, actor_id: 7 });
    expect(historyLineTime(historyLineForPages(audited) as never)).toBe('2026-10-05T14:00:00.000Z');
    const page = recordForPages({ audit_log: [audited] }, { history: ['audit_log'] });
    for (const search of ['overheard', 'T-9', 'watch this account']) expect(recordMatchesSearch(page, search), search).toBe(false);
  });

  it('of a removed memory, not its words; of a kept one, all of it; and the record itself is not changed', () => {
    const kept = { status: 'active', words: 'Wants one PDF', persons_statement: 'Yes', removed_at: null, state_history: [line] };
    const before = structuredClone(kept);
    expect(recordForPages(kept, { removed })).toEqual(kept);
    for (const gone of [{ ...kept, status: 'removed' }, { ...kept, status: 'forgotten' }, { ...kept, removed_at: '2026-10-06' }]) {
      const page = recordForPages(gone, { history: ['state_history'], removed });
      expect(page).not.toHaveProperty('words');
      expect(page).not.toHaveProperty('persons_statement');
      expect(JSON.stringify(page)).not.toMatch(/overheard|T-9|watch this account|Wants one PDF/);
    }
    expect(kept).toEqual(before);
  });

  it('so a search finds a record by what its pages show, and by nothing else it keeps', () => {
    const page = recordForPages({ name: 'Invoice 9', state_history: [line] }, { history: ['state_history'] });
    for (const search of ['invoice 9', 'Within the limit', 'Payments', 'usr_1']) expect(recordMatchesSearch(page, search), search).toBe(true);
    for (const search of ['overheard', 'T-9', 'watch this account', 'transition_metadata']) expect(recordMatchesSearch(page, search), search).toBe(false);
  });
});
