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
