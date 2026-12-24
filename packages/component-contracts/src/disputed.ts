import { historyAttribution } from './attribution.js';
import { formatDateTime } from './date-time.js';
import { historyLineTime } from './history-line.js';

export interface AuditSummaryValues {
  auditLog?: readonly unknown[];
  lastN?: number;
  showTransitionCount?: boolean;
  showLastTransitionTime?: boolean;
  showLastActor?: boolean;
}

/** Count actual transition records. Find the latest valid instant independently
 * of input order; invalid dates never become a plausible "latest" timestamp. */
export function auditSummary({ auditLog = [], lastN = 5 }: AuditSummaryValues) {
  const records = auditLog.filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === 'object' && !Array.isArray(entry));
  const dated = records.map((entry, index) => ({ entry, index, time: Date.parse(historyLineTime(entry) ?? '') }))
    .filter(row => Number.isFinite(row.time)).sort((a, b) => b.time - a.time || a.index - b.index);
  const latest = dated[0]?.entry;
  const at = historyLineTime(latest);
  // s244-m01 (#2829): the last actor is named as every history line names it; an entry that names no one keeps its id.
  const attribution = historyAttribution(latest);
  const id = typeof latest?.actor_id === 'string' && latest.actor_id.trim() ? latest.actor_id : 'Not recorded';
  const actor = attribution?.namesActor ? attribution.text : attribution ? `${id} · ${attribution.text}` : id;
  const limit = Number.isFinite(lastN) ? Math.max(0, Math.floor(lastN)) : 5;
  return { count: records.length, at, actor, timestamp: formatDateTime(at) || 'Not recorded', recent: dated.slice(0, limit).map(row => row.entry) };
}

export interface SortState { field: string; direction: 'asc' | 'desc'; active: boolean }
export interface SortIndicatorValues { sortField?: string; sortDirection?: string; sortActive?: boolean; triStateSort?: boolean; sortableFields?: readonly string[]; defaultSortField?: string; defaultSortDirection?: string }
export function initialSort(values: SortIndicatorValues): SortState {
  // s262 (1943): an empty field or direction is not given (Sortable's defaultSortField is "" when there is no default
  // sort), as HTML reads it, so the control names the first sortable field.
  return { field: values.sortField || values.defaultSortField || values.sortableFields?.[0] || 'name', direction: (values.sortDirection || values.defaultSortDirection) === 'desc' ? 'desc' : 'asc', active: values.sortActive ?? false };
}
export function nextSort(state: SortState, triState = true): SortState {
  if (!state.active) return { ...state, direction: 'asc', active: true };
  if (state.direction === 'asc') return { ...state, direction: 'desc' };
  return { ...state, direction: 'asc', active: !triState };
}
export function ariaSort(state: SortState): 'none' | 'ascending' | 'descending' { return state.active ? state.direction === 'asc' ? 'ascending' : 'descending' : 'none'; }
