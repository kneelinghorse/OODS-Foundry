/**
 * TypeScript types matching the on-disk YAML schema for OODS objects and traits.
 */

// ---- Shared Field Types ----

export interface FieldValidation {
  enum?: string[];
  enumFromParameter?: string;
  minLength?: number;
  maxLength?: number;
  maxLengthFromParameter?: string;
  minimum?: number;
  maximum?: number;
  minItems?: number;
  maxItems?: number;
  uniqueItems?: boolean;
  pattern?: string;
  format?: string;
  items?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface FieldDefinition {
  readOnly?: boolean;
  writeOnly?: boolean;
  type: string;
  required: boolean;
  requiredFromParameter?: string;
  description: string;
  default?: unknown;
  defaultFromParameter?: string;
  examples?: readonly unknown[];
  validation?: FieldValidation;
  /**
   * The object's data contract never supplies this field (for example, its API does not expose it yet). The field keeps
   * its place in the record's shape, but no view places it and sample records leave it absent (s213-m01).
   */
  unavailable?: boolean;
}

export interface SemanticMapping {
  semantic_type: string;
  token_mapping: string;
  ui_hints?: Record<string, string | boolean | number | Record<string, string> | string[]>;
}

// ---- Object Types ----

export interface ObjectHeader {
  name: string;
  version: string;
  domain: string;
  description: string;
  tags?: string[];
  /** s222-m03 (#2502 ruling 15): an internal object is left out of the public listings unless includeInternal is set. */
  visibility?: 'public' | 'internal';
}

export interface TraitReference {
  name: string;
  alias?: string;
  parameters?: Record<string, unknown>;
  /** Canonical trait field -> declared object field; null explicitly omits an unsupported field. */
  fieldBindings?: Record<string, string | null>;
}

export interface ChangelogEntry {
  version: string;
  date: string;
  description: string;
}

export interface ObjectMetadata {
  /** Limit an embedded object to its supported presentation contexts. */
  supportedContexts?: string[];
  /** The name of a detail screen's tab of read-only record fields ("Details" when absent). */
  detailTab?: string;
  /** Ordered record fields displayed in each list row; shared by imports and hand-written objects. */
  listColumns?: Array<{ field: string; label?: string }>;
  /**
   * s249-m01: lists of the records that point at this one, declared on the page that shows them (objects/related-lists.ts),
   * never as forward relationships, so they move nothing on the source objects' screens.
   */
  relatedLists?: RelatedList[];
  owners?: string[];
  steward?: string;
  maturity?: string;
  changelog?: ChangelogEntry[];
  references?: string[];
}

/** s249-m01: one item of a related row's line: a field of the source, or fixed words shown when the source's fields hold the given values. */
export type RelatedLineItem = string | { says: string; when: Record<string, string | number | boolean | null> }
  // s250-m04 (next step 1887, item 4): a field shown except when it holds one of the given values.
  | { field: string; says: string }
  | { field: string; except: string | number | boolean | null | Array<string | number | boolean | null> };

/** s249-m01: one source of a related list (objects/related-lists.ts says what each key means). */
export interface RelatedListSource {
  from: string | string[];
  via?: string;
  key?: string;
  /** s250-m01: a value of `{ present: true }` keeps a record that holds any value in the field. */
  when?: Record<string, string | number | boolean | null | { present: true }>;
  exclude?: string[];
  states?: string[];
  order?: string;
  inner?: string;
  seat?: string;
  kept?: { name: string; kind?: string };
  row?: { line?: RelatedLineItem[]; time?: string | { field: string; says: string } };
  /** s250-m01: on a source matched by a top-level field, each row carries its record's whole history. */
  lines?: boolean;
}

/** s249-m01: a list of the records that point at the subject, declared on the subject's own object. */
export interface RelatedList {
  id: string;
  label: string;
  empty?: string;
  filtered?: { one: string; other: string };
  note?: string;
  rowsNote?: string;
  collapsed?: boolean;
  afterEnd?: boolean;
  finality?: Array<'final' | 'not_final' | 'not_known'>;
  beside?: { field: string; one: string; other: string };
  /** s250-m01: the end afterEnd and finality read, from a date-time field of the subject, and the noun naming what ended. */
  endedAt?: { field: string; noun: string };
  sources: RelatedListSource[];
}

export interface ObjectRelationship {
  target: string;
  /** A field in the composed source object, including fields contributed by traits. */
  via: string;
  cardinality: 'one-to-one' | 'one-to-many' | 'many-to-one' | 'many-to-many';
  label: string;
}

export interface ObjectDefinition {
  object: ObjectHeader;
  relationships?: ObjectRelationship[];
  /** s222-m03 (#2502 ruling 14): authored sample records (partial, by field name), turned into per-field examples aligned
   * by index, trait fields included, so a sample app shows coherent records without copying trait fields. */
  samples?: Array<Record<string, unknown>>;
  traits: TraitReference[];
  schema: Record<string, FieldDefinition>;
  semantics: Record<string, SemanticMapping>;
  tokens: Record<string, unknown>;
  metadata: ObjectMetadata;
}

// ---- Trait Types ----

export interface TraitHeader {
  name: string;
  version: string;
  description: string;
  category: string;
  tags?: string[];
}

export interface ParameterDefinition {
  name: string;
  type: string;
  required: boolean;
  description: string;
  default?: unknown;
  validation?: FieldValidation;
}

export interface ViewExtension {
  component: string;
  position?: string;
  priority?: number;
  props?: Record<string, unknown>;
  /**
   * s245-m02: a form view that shows its field as a fact, read and not edited there (Decision's five facts beside an
   * approval's answer). The field stays in the form's record and gets no editing control. No 0.12.0 view carries it.
   */
  fact?: boolean;
}

export interface EventDefinition {
  description: string;
  payload: string[];
}

export interface StateMachineTransition {
  from: string;
  to: string;
  trigger: string;
  guard?: string;
}

export interface StateMachineDefinition {
  states: string[];
  initial: string;
  transitions: StateMachineTransition[];
}

export interface TraitAction {
  name: string;
  label?: string;
  icon?: string;
  confirmation?: boolean;
  confirmationMessage?: string;
  condition?: string;
  description?: string;
  [key: string]: unknown;
}

export interface TraitAccessibility {
  keyboard?: string;
  screenreader?: string;
  rule_reference?: string;
  notes?: string;
}

export interface TraitMetadata {
  created?: string;
  updated?: string;
  owners?: string[];
  maturity?: string;
  conflicts_with?: string[];
  accessibility?: TraitAccessibility;
  regionsUsed?: string[];
  examples?: string[];
  references?: string[];
}

export interface TraitDefinition {
  trait: TraitHeader;
  parameters: ParameterDefinition[];
  schema: Record<string, FieldDefinition>;
  semantics: Record<string, SemanticMapping>;
  view_extensions: Record<string, ViewExtension[]>;
  tokens: Record<string, unknown>;
  events?: Record<string, EventDefinition>;
  state_machine?: StateMachineDefinition;
  actions?: TraitAction[];
  dependencies: string[];
  metadata: TraitMetadata;
}
