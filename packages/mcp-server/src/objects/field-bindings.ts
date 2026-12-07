import type { ObjectDefinition } from './types.js';

/** Read a trait's field as the object keeps it. An explicit null binding drops it. */
export function boundField(
  definition: Pick<ObjectDefinition, 'traits'> | undefined,
  trait: string,
  field: string,
  fields?: Record<string, { unavailable?: boolean }>,
): string | undefined {
  const ref = definition?.traits?.find(entry => entry.name.split('/').pop() === trait);
  if (!ref) return undefined;
  const bindings = ref.fieldBindings ?? {};
  const name = Object.hasOwn(bindings, field) ? bindings[field] : field;
  if (typeof name !== 'string' || (fields && (!Object.hasOwn(fields, name) || fields[name]?.unavailable))) return undefined;
  return name;
}

/** The lifecycle field keeps its semantic type when the team renames it. */
export function statusFieldOf(fields: Record<string, { semanticType?: string }> | undefined): string {
  return Object.keys(fields ?? {}).find(name => fields?.[name]?.semanticType === 'status.state') ?? 'status';
}

/**
 * s259-m02 (settled 2.1): the field that carries a trait field's semantic type, else the trait's own name. A binding moves
 * the semantic type with it (trait-composer.ts bindTraitFields), so each reads the field a team bound, from the composed
 * fields alone. An object that gives a bound field another semantic type opts out, as it does for statusFieldOf.
 */
const roleField = (semanticType: string, fallback: string) =>
  (fields: Record<string, { semanticType?: string }> | undefined): string =>
    Object.keys(fields ?? {}).find(name => fields?.[name]?.semanticType === semanticType) ?? fallback;

/** Archivable's archive flag (is_archived). */
export const archiveFieldOf = roleField('status.archive.state', 'is_archived');
/** Archivable's archive time (archived_at). */
export const archivedAtFieldOf = roleField('status.archive.timestamp', 'archived_at');
/** Stateful's history (state_history). */
export const historyFieldOf = roleField('timeline.state_transition', 'state_history');
/** Timestampable's last event (last_event). */
export const lastEventFieldOf = roleField('audit.event.type', 'last_event');
/** Timestampable's last event time (last_event_at). */
export const lastEventAtFieldOf = roleField('audit.event.timestamp', 'last_event_at');
