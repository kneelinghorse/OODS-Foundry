import { historyLineForPages } from './history-line.js';

/**
 * s249-m04 (Interface 12): one search rule for every renderer. A record matches a search when any string or number value
 * at any depth contains it, ignoring case and the search's surrounding spaces: its fields, the values in its lists, and
 * the entries of its history, whose lines say who did what under which grant. Key names never match, so a search for
 * "name" or "actor" finds no record by its keys, and true, false and empty values are not text a person searched for.
 * The generated store's list and HTML's own list script apply this same rule (HTML's script carries the same steps), each
 * to the record as its pages may hold it (recordForPages): never to what no page shows.
 */
export const SEARCH_DEPTH = 8;

export function recordMatchesSearch(record: unknown, search: string | null | undefined): boolean {
  const needle = (search ?? '').trim().toLowerCase();
  if (!needle) return true;
  const visit = (value: unknown, depth: number): boolean => {
    if (typeof value === 'string' || typeof value === 'number') return String(value).toLowerCase().includes(needle);
    if (depth >= SEARCH_DEPTH || value === null || typeof value !== 'object') return false;
    return (Array.isArray(value) ? value : Object.values(value)).some(item => visit(item, depth + 1));
  };
  return visit(record, 0);
}

/** Where a record keeps what none of its pages shows, by the names the record gives them. */
export interface UnshownFields {
  /** Its logs, state_history and audit_log: a page may hold only part of each line (historyLineForPages). */
  history?: readonly string[];
  /** What a removed memory's pages hide: `fields`, once `state` is one of `states` or `at` holds a time. */
  removed?: { fields: readonly string[]; state?: string; states?: readonly string[]; at?: string };
}

/**
 * s266-m01 (next step 1968): a record without what Foundry hides on every one of its pages, for a list's page source, a
 * preview and a list's search. The whole record was sent, so a page's source held a line's `transition_metadata`, and a
 * removed memory's words where the product still supplied them. The record passed in is not changed.
 */
export function recordForPages<T extends object>(record: T, { history = [], removed }: UnshownFields): T {
  const values = { ...record } as Record<string, unknown>;
  for (const field of history) {
    const lines = values[field];
    if (Array.isArray(lines)) values[field] = lines.map(historyLineForPages);
  }
  const gone = removed && ((removed.state !== undefined && removed.states?.includes(String(values[removed.state])))
    || (removed.at !== undefined && String(values[removed.at] ?? '').trim() !== ''));
  if (gone) for (const field of removed.fields) delete values[field];
  return values as T;
}
