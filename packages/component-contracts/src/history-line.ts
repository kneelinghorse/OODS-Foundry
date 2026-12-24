/** The names a history line may give its time under: `at`, Stateful's own; `transitioned_at`, Auditable's; then the others pages have always read. */
const TIME_KEYS = ['at', 'transitioned_at', 'timestamp', 'datetime', 'time', 'createdAt', 'updatedAt'] as const;

/**
 * s266-m01 (next step 1968): when a history line says it happened: the first of its times that can be read, undefined when
 * it gives none. The timeline, the detail page and the related lists all take a line's time from here. Each kept its own
 * list of names, so a line that used `timestamp`, the name Stateful documented, was left out of the timeline and the related
 * lists. A number is not read as a time: nothing says whether it counts seconds or milliseconds.
 */
export function historyLineTime(entry: Readonly<Record<string, unknown>> | undefined): string | undefined {
  for (const key of TIME_KEYS) {
    const value = entry?.[key];
    if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString();
    if (typeof value === 'string' && Number.isFinite(Date.parse(value))) return value;
  }
  return undefined;
}

/** Everything a page prints of a history line, and the ids Stateful names beside it (attribution.ts), which a list's search finds. */
const SHOWN_KEYS = new Set<string>([
  ...TIME_KEYS, 'id', 'title', 'label', 'event', 'status', 'state', 'from', 'from_state', 'to', 'to_state', 'text', 'name', 'reason', 'detail', 'description', 'message',
  'actor', 'actorId', 'actor_id', 'actor_name', 'actor_kind', 'on_behalf_of_id', 'on_behalf_of_name', 'approved_by_id', 'approved_by_name',
  'approval_id', 'approval_level', 'grant_id', 'grant_name', 'task_id', 'task_name',
]);

/**
 * s266-m01 (next step 1968): a history line as a page may hold it. Anything else it keeps, such as Stateful's
 * `transition_metadata` and Auditable's `metadata`, is the product's own context: no page shows it, so no page is sent it and
 * no search finds a record by it. s266-m02: so is a record or a list kept under a name pages read, `actor: { name, email }`
 * among them: pages print the text, numbers and dates of a line, and nothing of that.
 */
export function historyLineForPages(entry: unknown): unknown {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return entry;
  return Object.fromEntries(Object.entries(entry).filter(([key, value]) => SHOWN_KEYS.has(key) && (value === null || typeof value !== 'object' || value instanceof Date)));
}
