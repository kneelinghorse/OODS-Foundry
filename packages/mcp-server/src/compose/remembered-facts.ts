/**
 * s255-m02 (settled 6 and 7): what a memory's own pages draw, by its state, alike in React, Vue and HTML.
 *
 * A removed memory holds no words, no note on its source and no statement from the person, so on its list rows, its card,
 * its detail page and its form those places, and what removing it would leave, are drawn only while the memory is not
 * removed: a product that still sends the words of a removed memory has them shown nowhere. What remains after the
 * removal is drawn only once it is removed. Each of the three always-shown places (how it was made, what removing it
 * would leave, what remains) reads its words for an absent value from its declared label ("Not known", "Not reported";
 * storedValueLabel).
 *
 * The states come from the record's own lifecycle (Stateful's states). s255-m04: a team's store names its removal in its own
 * words, so a state named removed, forgotten, deleted or erased is read as the removal (the first the lifecycle declares);
 * a removal time also hides the words. A field the object binds elsewhere (fieldBindings) is followed
 * to its bound name.
 */
import type { UiElement, UiSchema } from '../schemas/generated.js';
import { boundField } from '../objects/field-bindings.js';
import type { ComposedObject } from '../objects/trait-composer.js';
import { STATUSES_PROP, WHEN_UNSET_PROP } from '../codegen/binding-utils.js';

export const REMOVED_STATE = 'removed';
/** The names a store gives the state of a memory it no longer keeps, read as the removal. */
export const REMOVAL_STATES = [REMOVED_STATE, 'forgotten', 'deleted', 'erased'];
/** The places a memory keeps only while it is not removed, by the trait's field names. */
const KEPT_UNTIL_REMOVED = ['words', 'source_note', 'persons_statement', 'removing_leaves'];
/** The places drawn only once it is removed. */
const ONCE_REMOVED = ['remains'];

/** The field a read row shows: the child the composer marks as the read value. */
const rowField = (row: UiElement): string | undefined => {
  const value = row.children?.find(child => child.meta?.intent === 'read-only-field')?.props?.field;
  return typeof value === 'string' ? value : undefined;
};

/** The fields and states that decide which remembered facts the view can show. */
export function rememberedWordsGate(composed: Pick<ComposedObject, 'traits' | 'schema'>) {
  const remembered = composed.traits.find(trait => /(?:^|\/)Remembered$/.test(trait.ref.name));
  const lifecycle = composed.traits.find(trait => /(?:^|\/)Stateful$/.test(trait.ref.name));
  const states = lifecycle?.ref.parameters?.states;
  const values = Array.isArray(states) ? states.map(String) : [];
  const removedStates = values.filter(state => REMOVAL_STATES.includes(state));
  if (!remembered) return;
  const bound = (field: string) => boundField({ traits: [remembered.ref] }, 'Remembered', field, composed.schema);
  const removedAt = bound('removed_at');
  if (!removedStates.length && !removedAt) return;
  return {
    bound, removedAt, removedStates,
    lifecycleField: lifecycle && boundField({ traits: [lifecycle.ref] }, 'Stateful', 'status', composed.schema),
    open: removedStates.length ? values.filter(state => !REMOVAL_STATES.includes(state)).join(' ') : undefined,
  };
}

export function placeRememberedFacts(schema: UiSchema, composed: Pick<ComposedObject, 'traits' | 'schema'>, context?: string): void {
  if (context !== undefined && !['list', 'card', 'detail', 'form'].includes(context)) return;
  const gate = rememberedWordsGate(composed);
  if (!gate) return;
  const { bound, removedAt, removedStates: [removal], lifecycleField, open } = gate;
  const kept = new Set(KEPT_UNTIL_REMOVED.map(bound).filter((field): field is string => typeof field === 'string'));
  const after = new Set(ONCE_REMOVED.map(bound).filter((field): field is string => typeof field === 'string'));
  const walk = (node: UiElement, hiddenWithParent = false): void => {
    // A detail or form row holds its value in a child; a list row's or a card's cell names its field itself.
    const cell = node.component === 'LabelCell' && typeof node.props?.field === 'string' ? node.props.field : undefined;
    const field = cell ?? (node.id.endsWith('-read-field') || node.meta?.intent === 'form-fact' ? rowField(node) : undefined);
    const handwrittenBinding = context === undefined && Object.entries(node.props ?? {}).some(([key, value]) =>
      (key === 'field' || key.endsWith('Field')) && typeof value === 'string' && kept.has(value));
    const hidesWords = !hiddenWithParent && ((field !== undefined && kept.has(field)) || handwrittenBinding);
    if (hidesWords) {
      if (context === undefined) {
        // A hand-written schema can bind words without listing the fields that govern their visibility.
        for (const gateField of [lifecycleField, removedAt]) {
          if (!gateField) continue;
          const fields = schema.objectSchema ??= {};
          if (!Object.hasOwn(fields, gateField)) fields[gateField] = {
            type: composed.schema[gateField]!.type, required: false,
            ...(gateField === lifecycleField ? { semanticType: 'status.state' } : {}),
          };
          // s259-m01 (settled 1.5): the record's state is read from the registered object's own lifecycle field, even where
          // the view's copy of that field has lost its semantic type (the renderers find the state by it, statusFieldOf).
          else if (gateField === lifecycleField && fields[gateField]!.semanticType !== 'status.state') {
            fields[gateField] = { ...fields[gateField]!, semanticType: 'status.state' };
          }
        }
      }
      const allowed = node.props?.[STATUSES_PROP];
      const states = open !== undefined && typeof allowed === 'string'
        ? allowed.split(' ').filter(state => open.split(' ').includes(state)).join(' ') : open;
      node.props = { ...node.props, ...(states !== undefined ? { [STATUSES_PROP]: states } : {}), ...(removedAt ? { [WHEN_UNSET_PROP]: removedAt } : {}) };
    } else if (removal && field && after.has(field)) {
      node.props = { ...node.props, [STATUSES_PROP]: removal };
    }
    node.children?.forEach(child => walk(child, hiddenWithParent || hidesWords));
  };
  for (const screen of schema.screens) walk(screen as UiElement);
}
