import { enumOptionLabel } from './status-registry.js';
import { historyAttribution } from './attribution.js';
import { historyLineTime } from './history-line.js';
import { billingSummary, formatBillingAmount } from './billing.js';

/** A stable display policy shared by generated screens, components, and SSR. */
/**
 * A record's date-time as every record screen shows it, labelled with the zone it is shown in: "Dec 31, 2026, 10:59 AM
 * UTC". s249-m04 (Interface 13): a date-time names its zone, so a reader never takes UTC for their own time; a date alone
 * ("Dec 31, 2026") names none. The zone's name comes from a formatter of its own, since combining timeZoneName with
 * dateStyle or timeStyle throws.
 */
export function formatDateTime(value: string | number | Date | null | undefined, options: { locale?: string; timeZone?: string; dateOnly?: boolean } = {}): string {
  if (value == null || value === '') return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const locale = options.locale ?? 'en-US';
  // A zone no formatter knows (a record's own text, "UTC+2") is shown in UTC, and labelled so, rather than throwing.
  const timeZone = knownTimeZone(options.timeZone) ? options.timeZone! : 'UTC';
  const text = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium', ...(options.dateOnly ? {} : { timeStyle: 'short' as const }), timeZone,
  }).format(date);
  return options.dateOnly ? text : `${text} ${timeZoneLabel(date, timeZone, locale)}`;
}

/** Whether Intl knows a zone; an unknown one makes every formatter for it throw. */
function knownTimeZone(timeZone: string | undefined): boolean {
  if (!timeZone) return false;
  try { new Intl.DateTimeFormat('en-US', { timeZone }); return true; } catch { return false; }
}

/** The short name of the zone a date-time is shown in ("UTC"), or the zone's own id where the locale names none. */
export function timeZoneLabel(date: Date, timeZone = 'UTC', locale = 'en-US'): string {
  return new Intl.DateTimeFormat(locale, { timeZone, timeZoneName: 'short' }).formatToParts(date).find(part => part.type === 'timeZoneName')?.value ?? timeZone;
}

/** UTC datetime-local controls round-trip the same instant as deterministic displays. */
export function dateTimeInputValue(value: unknown): string {
  if (typeof value !== 'string' || !value) return '';
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return value;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 16) : '';
}

/** Absence stays absent; boolean summary terms use readable answers. */
export function summaryValue(value: unknown): string | undefined {
  return value == null ? undefined : typeof value === 'boolean' ? value ? 'Yes' : 'No' : String(value);
}

export interface CollectionEvent {
  id: string;
  title: string;
  /** When it happened; empty when a history line gives no time. */
  at: string;
  description: string;
  kind: 'state' | 'payment';
  /** s244-m01 (#2829): who acted, for whom and who approved, when the history entry names them (historyAttribution). */
  attribution?: string;
}

const isDated = (event: CollectionEvent) => Number.isFinite(Date.parse(event.at));

/**
 * Events in the order they happened; ties retain source order. s266-m01 (next step 1968): an event with no readable date
 * keeps its place, after the event before it, or first where none is before it. It was left out, so the timeline said less
 * than the detail page. A payment with no date is still left out: its date is what says it was made, or is due.
 */
export function chronologicalEvents(events: readonly CollectionEvent[]): CollectionEvent[] {
  let time = -Infinity;
  return events.filter(event => isDated(event) || event.kind !== 'payment')
    .map((event, index) => { if (isDated(event)) time = Date.parse(event.at); return { event, index, time }; })
    .sort((a, b) => a.time - b.time || a.index - b.index)
    .map(({ event }) => event);
}

/** A number's declared display format (a field's ui_hints.format). */
export type NumberDisplayFormat = 'percent' | 'quantity';

/**
 * s223-m01 (#2527 ruling 4): a declared number reads as a person writes it. percent holds percent units (12.5 reads
 * 12.5%, -41 reads -41%); quantity is grouped (86420 reads 86,420). Undefined for a value that is not a finite number.
 */
export function formatDeclaredNumber(value: unknown, format: NumberDisplayFormat): string | undefined {
  const number = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
  if (!Number.isFinite(number)) return undefined;
  return format === 'percent'
    ? new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 2 }).format(number / 100)
    : new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(number);
}

/**
 * A declared label for a stored value. s255-m02: a label keyed '' is the words for a value the record does not hold
 * ("Not known"), so a place that always shows says so where the record holds none; without that key an absent value has
 * no label, as before.
 */
export function storedValueLabel(value: unknown, labels?: Readonly<Record<string, string>>): string | undefined {
  if (!labels || value !== null && typeof value === 'object') return undefined;
  const key = value == null ? '' : String(value);
  return Object.hasOwn(labels, key) ? labels[key] : undefined;
}

/** Format declared scalar display fields without changing the underlying record. */
export function formatReadOnlyValue(value: unknown, type: string, code = false, format?: NumberDisplayFormat, labels?: Readonly<Record<string, string>>): string {
  const label = storedValueLabel(value, labels);
  if (label !== undefined) return label;
  if (value == null || value === '') return 'Not recorded';
  type = type.replace(/\?$/, '');
  if (type === 'date' || type === 'datetime') return formatDateTime(value as string | number | Date, { dateOnly: type === 'date' }) || 'Invalid date';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (format && !Array.isArray(value)) {
    const formatted = formatDeclaredNumber(value, format);
    if (formatted !== undefined) return formatted;
  }
  if (Array.isArray(value)) {
    if (value.some(item => item !== null && typeof item === 'object')) return `${value.length} ${value.length === 1 ? 'record' : 'records'}`;
    return value.map(item => summaryValue(item) ?? '').join(', ') || 'None recorded';
  }
  const text = String(value);
  return code ? text.replace(/[_-]+/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase()) : text;
}

/** The first of a history line's words that says something. An empty one is passed over, as the detail page does. */
function lineText(entry: Record<string, unknown>, ...keys: string[]): string | undefined {
  const value = keys.map(key => entry[key]).find(value => typeof value === 'number' || typeof value === 'boolean' || typeof value === 'string' && value !== '');
  return value === undefined ? undefined : String(value);
}

/**
 * What a history line is called: its own words, the state it moved to, and where it names none, the order the detail page
 * reads (StatusTimeline). s266-m01: a line that names no state, a reason added later among them, was left out of the timeline.
 */
function historyLineTitle(entry: Record<string, unknown>, to: string | undefined): string {
  const event = lineText(entry, 'event'), state = lineText(entry, 'status', 'state');
  return lineText(entry, 'label', 'title') ?? (to !== undefined ? enumOptionLabel(to) : undefined)
    ?? (event !== undefined ? formatReadOnlyValue(event, 'string', true) : undefined)
    ?? (state !== undefined ? enumOptionLabel(state) : undefined) ?? lineText(entry, 'text', 'name') ?? 'Event';
}

/**
 * Workflow apps and standalone previews project the same actual record events. s266-m01: every line of the record's history
 * is one, whatever name it gives its time and whether or not it names a state, as the detail page shows them.
 */
export function recordCollectionEvents(record: Record<string, unknown>, options: { historyField?: string; payments?: Array<{ field: string; title: string }>; minorUnits?: number } = {}): CollectionEvent[] {
  const source = record[options.historyField ?? 'state_history'];
  const events: CollectionEvent[] = Array.isArray(source) ? source.flatMap((entry, index) => {
    if (entry == null) return [];
    if (typeof entry !== 'object' || Array.isArray(entry)) return [{ id: 'state-' + index, title: String(entry), at: '', description: '', kind: 'state' as const }];
    const at = historyLineTime(entry) ?? '';
    const attribution = historyAttribution(entry)?.text;
    return [{ id: 'state-' + index, title: historyLineTitle(entry, lineText(entry, 'to', 'to_state')), at, description: lineText(entry, 'reason', 'detail', 'description', 'message') ?? '', kind: 'state' as const, ...(attribution ? { attribution } : {}) }];
  }) : [];
  // s266-m02: a log kept newest first is read from its end, so a line with no date stays between the lines it was written between.
  const times = events.filter(isDated).map(event => Date.parse(event.at));
  if (times.length > 1 && times[0]! > times[times.length - 1]! && times.every((time, index) => index === 0 || time <= times[index - 1]!)) events.reverse();
  // s220-m01 (#2461): a payment the record has recorded is described by its own amount, never the current price. After an
  // edit to the price, "Last payment Sep 3" read the new "€19.99 · yearly" beside a chart of the €149.00 actually paid.
  const recorded = Array.isArray(record.payment_history) ? record.payment_history : [];
  // s266-m01: an amount, a currency or an interval the record does not hold is said to be missing ("No amount · No interval").
  const held = (value: unknown): string => value == null ? '' : String(value);
  for (const source of options.payments ?? []) {
    const at = record[source.field];
    if (typeof at !== 'string') continue;
    const paid = recorded.find(row => row && typeof row === 'object' && Date.parse(row.at) === Date.parse(at) && typeof row.amount === 'number');
    const description = paid
      ? formatBillingAmount(paid.amount, held(paid.currency ?? record.currency), options.minorUnits ?? 100)
      : billingSummary(held(record.amount) === '' ? undefined : Number(record.amount), held(record.currency), options.minorUnits ?? 100, held(record.billing_interval));
    events.push({ id: 'payment-' + source.field, title: source.title, at, description, kind: 'payment' });
  }
  // A typed date has its own meaning; never invent a creation event for a period. A record with no recorded history or
  // payment shows its first dated fact; s222-m03 (#2502 ruling 14): when it has both, that is when it was created and its
  // last event, unless the last event is the creation itself. s266-m01: lines with no date stand between the two, and a
  // last event the record does not name reads "Last event", where it read "Updated".
  if (!events.some(isDated)) {
    const lastEvent = held(record.last_event);
    const dated = [{ field: 'created_at', title: 'Created' }, { field: 'last_event_at', title: lastEvent.split(/[_-]/).filter(Boolean).map(part => part.charAt(0).toUpperCase() + part.slice(1)).join(' ') || 'Last event' }, { field: 'issued_at', title: 'Issued' }, { field: 'period_start', title: 'Period started' }, { field: 'ownership_transferred_at', title: 'Ownership transferred' }]
      .filter(source => typeof record[source.field] === 'string' && Number.isFinite(Date.parse(record[source.field] as string)));
    const both = dated[0]?.field === 'created_at' && dated[1]?.field === 'last_event_at' && lastEvent !== 'created';
    for (const [index, source] of dated.slice(0, both ? 2 : 1).entries()) events[index ? 'push' : 'unshift']({ id: 'record-' + source.field, kind: 'state', title: source.title, at: record[source.field] as string, description: '' });
  }
  // s222-m03 (#2502 ruling 13): an archive, a restore and a cancellation request are events of the record too (the
  // Archivable and Cancellable fields). The timeline shows them on this rail instead of in a card of their own, which read
  // "No events recorded." on every record that was never archived or cancelled.
  for (const [field, title, reason] of [['archived_at', 'Archived', 'archive_reason'], ['restored_at', 'Restored', undefined], ['cancellation_requested_at', 'Cancellation requested', 'cancellation_reason']] as const) {
    const at = record[field];
    if (typeof at === 'string' && Number.isFinite(Date.parse(at))) events.push({ id: 'record-' + field, kind: 'state', title, at, description: reason && typeof record[reason] === 'string' ? String(record[reason]) : '' });
  }
  return chronologicalEvents(events);
}

/**
 * s223-m02 (#2527 ruling 13i, #2521): the summary an AddressCollectionPanel shows of a record's addresses, one line per
 * entry (its role, street lines, city, region and postal code) with the entries separated by semicolons, for example
 * "home, 8 Lake Road, Madison, WI, 53703". A generated workflow's store prints the same line (collectionSummary); a single
 * screen and the HTML renderer print it from here. A record with no addresses reads as an empty string.
 */
export function addressCollectionSummary(entries: unknown): string {
  const asRecord = (value: unknown): Record<string, unknown> => value && typeof value === 'object' ? value as Record<string, unknown> : {};
  return (Array.isArray(entries) ? entries : []).map(entry => {
    const address = asRecord(asRecord(entry).address);
    const street = Array.isArray(address.addressLines) ? address.addressLines.map(String).join(', ') : '';
    return [asRecord(entry).role, street, String(address.locality ?? ''), String(address.administrativeArea ?? ''), String(address.postalCode ?? '')].filter(Boolean).join(', ');
  }).join('; ');
}

const UUID_REFERENCE =/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A label is authoritative only alongside its actual reference; never infer a related entity. */
export function formatReferenceLabel(identifier: unknown, label?: unknown, subject = 'Reference'): string {
  if (identifier == null || identifier === '') return `${subject} unavailable`;
  if (typeof label === 'string' && label.trim() && !UUID_REFERENCE.test(label.trim())) return label;
  return `${subject} reference not resolved`;
}

/**
 * s248-m01 (next step 1861): a select's options with the record's own value first when the select does not list it, so a
 * select never shows another record's name for the one the record holds: a native select shows its first option for a
 * value it does not list (React, HTML) or nothing at all (Vue), and Article's form read "Dana Whitfield" for an article
 * Elena Park wrote. The value is named by the record's kept name, authoritative only beside its own reference (as
 * formatReferenceLabel holds); a UUID with no kept name reads "<subject> reference not resolved", and any other value, a
 * readable id included, reads as itself. A select that lists the value, or a record with no value, keeps its options as they are.
 */
export function selectOptionsWithValue(options: ReadonlyArray<{ value: string; label: string }>, value: unknown, keptName?: unknown, subject = 'Reference'): Array<{ value: string; label: string }> {
  if (value == null || value === '' || options.some(option => option.value === String(value))) return [...options];
  const named = typeof keptName === 'string' && keptName.trim() && !UUID_REFERENCE.test(keptName.trim()) ? keptName.trim() : undefined;
  const label = named ?? (UUID_REFERENCE.test(String(value)) ? `${subject} reference not resolved` : String(value));
  return [{ value: String(value), label }, ...options];
}

/** The two fallbacks formatReferenceLabel writes when a reference has no name to show. */
const UNRESOLVED_REFERENCE_LABEL = / (?:unavailable|reference not resolved)$/;

/**
 * s250-m04 (next step 1887, item 2): the owner's kind as a word, as a detail page writes an enum's value ("User", "Team"),
 * never the stored code; one formatter for React, Vue and HTML. Undefined when there is none.
 */
export function ownerKindLabel(value: unknown): string | undefined {
  const word = typeof value === 'string' ? value.trim().replace(/[_-]+/g, ' ') : '';
  return word ? `${word.charAt(0).toUpperCase()}${word.slice(1)}` : undefined;
}

/**
 * s223-m01 (#2527 ruling 6): ownership on a card as one phrase, "Owned by Pricing and packaging · Team", or by its type
 * alone when the owner has no name to show ("Team-owned"). Undefined when there is nothing to say.
 */
export function ownershipPhrase(ownerLabel?: unknown, ownerType?: unknown, role?: unknown): string | undefined {
  const text = (value: unknown): string | undefined => typeof value === 'string' && value.trim() ? value.trim() : undefined;
  const name = text(ownerLabel) && !UNRESOLVED_REFERENCE_LABEL.test(text(ownerLabel)!) ? text(ownerLabel) : undefined;
  const type = ownerKindLabel(ownerType);
  const parts = name ? [`Owned by ${name}`, type, text(role)] : type ? [`${type}-owned`, text(role)] : [];
  return parts.filter(Boolean).join(' · ') || undefined;
}

/** Keep authored record keys and the Transaction fallback; UUIDs belong in technical inspection. */
export function formatRecordLabel(value: unknown, readableIdentifier = false): string {
  return typeof value === 'string' && UUID_REFERENCE.test(value.trim()) ? readableIdentifier ? `Record …${value.trim().slice(-8)}` : 'Record name unavailable' : String(value ?? '');
}
