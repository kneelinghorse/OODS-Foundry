import { proposeLists, type ListProposal } from './list-proposals.js';
import { identifierField, recordKeyField } from '../objects/record-identity.js';
import { isMailboxAddress, sampleValue } from './samples.js';
import { approvalRecord, changeKind, grantRecord, initialStateOf, memoryRecord, namedForEnd, namedForRemoval, namedForState, suggestTraits, workRecord } from './proposals.js';
import { dump } from 'js-yaml';
import { validateDefinition } from '../tools/object.validate.js';
import { normalizeObjectDocument } from '../objects/object-loader.js';
import { parameterProblems } from '../objects/parameter-validation.js';
import { hasTrait, loadTrait } from '../objects/trait-loader.js';
import { composeObject } from '../objects/trait-composer.js';
import { populateObjectSchema } from '../compose/object-slot-filler.js';
import type { ObjectDefinition, FieldDefinition, SemanticMapping, TraitReference } from '../objects/types.js';
import type { UiSchema } from '../schemas/generated.js';
import { normalizeSource, type Hub, type Normalized, type ReportEntry } from './hub.js';
import { canonical, escapePointer, hash, isMap, walk, wrappedReference, type MapValue, type Origin, type SourceInput } from './source.js';

export type Proposal = { id: string; trait: TraitReference; grade: 'strong' | 'medium' | 'weak'; evidence: Array<Origin & { kind: 'declaration' | 'structure' | 'name'; reason: string }>; effects: string; valid: boolean; errors: string[];
  /** s255-m04: the field labels acceptance writes beside the trait (Remembered: how a source's own origin values read). */
  semantics?: Record<string, SemanticMapping> };
export type Draft = { name: string; sourceName: string; origin: Origin; yaml: string; definition: ObjectDefinition; proposals: Proposal[]; lists?: ListProposal[]; dependencies: string[] };
export type ImportResult = Normalized & { drafts: Draft[]; cycles: string[][]; counts: { total: number; mapped: number; proposed: number; unmapped: number; fields: number; mappedFields: number } };
const formats: Record<string, string> = { uuid: 'uuid', 'date-time': 'datetime', date: 'date', email: 'email', uri: 'url', url: 'url' };
const fieldConstraints = new Set(['minLength', 'maxLength', 'minimum', 'maximum', 'minItems', 'maxItems', 'uniqueItems', 'pattern', 'format', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf']);
const text = (value: unknown, fallback: string) => typeof value === 'string' && value.trim() ? value : fallback;
const targetName = (schema: MapValue) => typeof schema.$ref === 'string' && schema.$ref.startsWith('#/$defs/') ? schema.$ref.slice(8) : undefined;

/** Intersections preserve constraints; contradictory field shapes are reported rather than overwritten. */
function intersect(left: MapValue, right: MapValue): MapValue {
  const result = { ...left };
  for (const key of Object.keys(right)) {
    const a = result[key], b = right[key];
    if (a === undefined || canonical(a) === canonical(b)) { result[key] = b; continue; }
    if (key === 'properties') {
      result.properties = { ...a };
      for (const field of Object.keys(b)) Object.defineProperty(result.properties, field, { value: Object.hasOwn(a, field) ? { allOf: [a[field], b[field]] } : b[field], enumerable: true, configurable: true, writable: true });
    } else if (key.startsWith('x-') && key !== 'x-oods-conflict') result[key] = isMap(a) && isMap(b) ? { ...a, ...b } : b;
    else if (key === 'required') result[key] = [...new Set([...a, ...b])].sort();
    else if (key === 'enum') result[key] = a.filter((v: unknown) => b.some((other: unknown) => canonical(v) === canonical(other)));
    else if (key === 'type') {
      const shared = (Array.isArray(a) ? a : [a]).filter(v => (Array.isArray(b) ? b : [b]).includes(v));
      if (!shared.length) result['x-oods-conflict'] = 'allOf has incompatible types';
      else result.type = shared.length === 1 ? shared[0] : shared;
    } else if (['minimum', 'exclusiveMinimum', 'minLength', 'minItems'].includes(key)) result[key] = Math.max(a, b);
    else if (['maximum', 'exclusiveMaximum', 'maxLength', 'maxItems'].includes(key)) result[key] = Math.min(a, b);
    else if (key === 'readOnly' || key === 'writeOnly') result[key] = a || b;
    else if (['title', 'description', 'example', 'examples', 'default', 'discriminator'].includes(key)) { /* keep first annotation, provenance retains both */ }
    else result['x-oods-conflict'] = `allOf has incompatible ${key} constraints`;
  }
  if (Array.isArray(result.enum) && !result.enum.length) result['x-oods-conflict'] = 'allOf has no common enum values';
  for (const [min, max] of [['minimum', 'maximum'], ['minLength', 'maxLength'], ['minItems', 'maxItems']]) if (result[min] > result[max]) result['x-oods-conflict'] = `allOf has contradictory ${min}/${max}`;
  return result;
}

function effective(schema: MapValue, hub: Hub, active = new Set<string>()): MapValue {
  let result: MapValue = {};
  const target = targetName(schema);
  if (target) {
    if (active.has(target)) return { ...schema, 'x-oods-conflict': 'Recursive inheritance cannot be flattened; reference retained in hub.' };
    result = effective(hub.$defs[target] ?? {}, hub, new Set([...active, target]));
  }
  for (const branch of Array.isArray(schema.allOf) ? schema.allOf : []) {
    if (!isMap(branch)) { if (branch === false) result['x-oods-conflict'] = 'allOf contains false'; continue; }
    result = intersect(result, effective(branch, hub, active));
  }
  const own = Object.fromEntries(Object.entries(schema).filter(([key]) => !['$ref', 'allOf'].includes(key)));
  return intersect(result, own);
}

/**
 * s244-m03 (#2835): proto3's JSON mapping writes an enum field as an anyOf (or oneOf) of its string values, its
 * `^X_UNSPECIFIED$` sentinel pattern and/or its int32 wire form (A2A's TaskStatus.state). That union is the string enum:
 * the sentinel is not a value of the field and the integer is the same values on the wire. Anything else stays a union.
 */
export function protobufEnum(schema: MapValue, hub: Hub): { key: 'anyOf' | 'oneOf'; index: number; values: string[] } | undefined {
  const key = Array.isArray(schema.anyOf) ? 'anyOf' : Array.isArray(schema.oneOf) ? 'oneOf' : undefined;
  if (!key || schema.anyOf && schema.oneOf) return undefined;
  const branches = (schema[key] as unknown[]).map(branch => isMap(branch) ? effective(branch, hub) : branch);
  if (branches.length < 2 || branches.length > 3 || !branches.every(isMap)) return undefined;
  const stringEnum = (branch: MapValue) => branch.type === 'string' && Array.isArray(branch.enum) && branch.enum.length > 0 && branch.enum.every((value: unknown) => typeof value === 'string');
  const sentinel = (branch: MapValue) => branch.type === 'string' && branch.enum === undefined && typeof branch.pattern === 'string' && /^\^[A-Z0-9_]*UNSPECIFIED\$$/.test(branch.pattern);
  const wire = (branch: MapValue) => branch.type === 'integer' && branch.enum === undefined;
  const enums = branches.flatMap((branch, index) => stringEnum(branch as MapValue) ? [index] : []);
  if (enums.length !== 1 || !branches.every((branch, index) => index === enums[0] || sentinel(branch as MapValue) || wire(branch as MapValue))) return undefined;
  const values = ((branches[enums[0]] as MapValue).enum as string[]).filter(value => !/(?:^|_)UNSPECIFIED$/.test(value));
  return values.length ? { key, index: enums[0], values } : undefined;
}

export function dependencyOrder(drafts: Draft[]): { drafts: Draft[]; cycles: string[][] } {
  const byName = new Map(drafts.map(draft => [draft.name, draft]));
  const ordered: Draft[] = [], done = new Set<string>(), active: string[] = [], cycles: string[][] = [];
  const visit = (name: string) => {
    if (done.has(name)) return;
    const loop = active.indexOf(name);
    if (loop >= 0) { cycles.push([...active.slice(loop), name]); return; }
    const draft = byName.get(name);
    if (!draft) return;
    active.push(name);
    for (const target of draft.dependencies) if (target !== name) visit(target);
    active.pop(); done.add(name); ordered.push(draft);
  };
  [...byName.keys()].sort().forEach(visit);
  return { drafts: ordered, cycles };
}

export function draftSource(input: SourceInput): ImportResult {
  const normalized = normalizeSource(input);
  const { hub, report } = normalized;
  const provenance = hub['x-oods'].provenance;
  const byOrigin = new Map<string, ReportEntry[]>();
  for (const entry of report) {
    const key = `${entry.file}#${entry.pointer}`;
    const entries = byOrigin.get(key) ?? []; entries.push(entry); byOrigin.set(key, entries);
  }
  const mark = (origin: Origin | undefined, outcome: ReportEntry['outcome'], reason: string, kind?: ReportEntry['kind']) => {
    if (!origin) return;
    for (const entry of byOrigin.get(`${origin.file}#${origin.pointer}`) ?? []) if (!kind || entry.kind === kind) { entry.outcome = outcome; entry.reason = reason; }
  };
  const shapes = new Map(Object.keys(hub.$defs).sort().map(name => [name, effective(hub.$defs[name], hub)]));
  const objectNames = new Set([...shapes.entries()].filter(([, shape]) => isMap(shape.properties) && Object.keys(shape.properties).length && !shape['x-oods-conflict']).map(([name]) => name));
  /** s244-m03 (#2836): the one state enum a referenced record holds (its field named state or status), when it holds exactly one. */
  const statusStates = (target: string): { field: string; values: string[]; protobuf?: ReturnType<typeof protobufEnum> } | undefined => {
    const found = Object.entries(shapes.get(target)?.properties ?? {}).filter(([name]) => /^(state|status)$/i.test(name)).flatMap(([name, property]) => {
      if (!isMap(property)) return [];
      const declared = effective(property, hub), protobuf = protobufEnum(declared, hub);
      const values = protobuf?.values ?? (declared.type === 'string' && Array.isArray(declared.enum) && declared.enum.every((value: unknown) => typeof value === 'string') ? declared.enum as string[] : undefined);
      return values && values.length > 1 ? [{ field: name, values, protobuf }] : [];
    });
    return found.length === 1 ? found[0] : undefined;
  };
  const drafts: Draft[] = [];
  for (const [name, shape] of shapes) {
    const base = `/$defs/${name}`, origin = provenance[base];
    if (!objectNames.has(name)) {
      mark(origin, 'unmapped', shape['x-oods-conflict'] ?? (shape.oneOf || shape.anyOf ? 'Variant container retained; choose a concrete variant schema.' : 'No object properties to project.'), 'schema'); continue;
    }
    const fields: Record<string, FieldDefinition> = {}, semantics: Record<string, SemanticMapping> = {};
    const relationships: NonNullable<ObjectDefinition['relationships']> = [];
    const proposals: Proposal[] = [];
    /** Each string enum's Stateful configuration and its evidence, by field. */
    const lifecycles = new Map<string, { trait: TraitReference; evidence: Proposal['evidence'][number] }>();
    const sampleSchemas: Record<string, MapValue> = {};
    const samples: Array<Record<string, unknown>> = [{}, {}, {}, {}, {}];
    const propose = (trait: TraitReference, grade: Proposal['grade'], evidence: Proposal['evidence']) => {
      const errors = hasTrait(trait.name) ? parameterProblems(trait.name, trait.parameters ?? {}).map(p => p.message) : [`Unknown trait ${trait.name}`];
      for (const item of evidence) {
        const entries = byOrigin.get(`${item.file}#${item.pointer}`) ?? [];
        for (const entry of entries) if (entry.kind === 'keyword') { entry.outcome = 'proposed'; entry.reason = `Evidence for ${trait.name}; acceptance required.`; }
      }
      const previous = proposals.find(proposal => proposal.trait.name === trait.name);
      if (previous) {
        if (canonical(previous.trait) !== canonical(trait)) report.push({ ...evidence[0], object: name, kind: 'keyword', outcome: 'unmapped', reason: `Alternative ${trait.name} configuration retained as evidence; one configuration is proposed by evidence grade, then source field order. ${errors.length ? errors.join('; ') : 'Review the selected field binding before acceptance.'}` });
        const rank = { strong: 3, medium: 2, weak: 1 };
        if (rank[grade] > rank[previous.grade] || grade === previous.grade && previous.errors.length > 0 && !errors.length) { previous.trait = trait; previous.grade = grade; previous.errors = errors; previous.valid = !errors.length; }
        previous.evidence.push(...evidence.filter(item => !previous.evidence.some(old => canonical(old) === canonical(item))));
        previous.id = hash(canonical({ name, trait: previous.trait, evidence: previous.evidence })).slice(0, 16);
        return;
      }
      proposals.push({ id: hash(canonical({ name, trait, evidence })).slice(0, 16), trait, grade, evidence, valid: !errors.length, errors,
        effects: trait.fieldBindings ? `Acceptance adds ${trait.name}'s views with the declared fieldBindings; null bindings omit unsupported fields. No trait is applied to this draft.` : `Acceptance adds ${trait.name}'s canonical fields and views. Review field alignment; no trait is applied to this draft.` });
    };
    // Inherited fields keep the original declaration's provenance, including same-folder references.
    const fieldOrigins = (field: string): Array<{ path: string; origin: Origin }> => {
      const suffix = `/properties/${escapePointer(field)}`;
      const candidates: Array<{ path: string; origin: Origin }> = [];
      const seen = new Set<string>();
      const find = (node: MapValue, at: string) => {
        if (seen.has(at)) return; seen.add(at);
        if (node.properties && Object.hasOwn(node.properties, field) && provenance[at + suffix]) candidates.push({ path: at + suffix, origin: provenance[at + suffix] });
        const target = targetName(node); if (target) find(hub.$defs[target], `/$defs/${target}`);
        (node.allOf ?? []).forEach((branch: MapValue, i: number) => { if (isMap(branch)) find(branch, `${at}/allOf/${i}`); });
      };
      find(hub.$defs[name], base);
      return candidates;
    };
    // s255-m01 (G4): a record of changes, by its name and a field named for the kind of change (MemoryHistoryEntry.event).
    const changeRecord = Object.keys(shape.properties).some(field => changeKind(name, field));
    for (const field of Object.keys(shape.properties).sort()) {
      const raw = shape.properties[field];
      const places = fieldOrigins(field);
      const fieldOrigin = places[0]?.origin ?? origin;
      const fieldPath = places[0]?.path ?? `${base}/properties/${escapePointer(field)}`;
      const markField = (outcome: ReportEntry['outcome'], reason: string) => places.forEach(place => mark(place.origin, outcome, reason, 'property'));
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(field) || ['__proto__', 'prototype', 'constructor'].includes(field)) { markField('unmapped', 'Field name is not a valid object/code identifier; rename explicitly before applying.'); continue; }
      if (!isMap(raw)) { markField('unmapped', 'Boolean schemas have no concrete field type.'); continue; }
      let schema = effective(raw, hub);
      let nullable = false, referenceSchema = raw;
      const union = schema.oneOf ?? schema.anyOf;
      if (Array.isArray(union) && union.length === 2 && union.filter((branch: MapValue) => branch.type === 'null').length === 1) {
        nullable = true;
        const branch = union.find((branch: MapValue) => branch.type !== 'null');
        const { oneOf: _one, anyOf: _any, ...rest } = schema;
        referenceSchema = branch;
        schema = intersect(effective(branch, hub), rest);
      }
      // s244-m03 (#2835): a proto3 JSON enum union is its string values; the UNSPECIFIED sentinel is not a value.
      const protobuf = protobufEnum(schema, hub);
      if (protobuf) {
        // The default proto3 writes is the sentinel's wire value (0), which names no state; a named default is kept.
        const { oneOf: _one, anyOf: _any, default: fallback, ...rest } = schema;
        schema = { ...rest, type: 'string', enum: protobuf.values, ...(protobuf.values.includes(fallback) ? { default: fallback } : {}) };
        for (const place of places) for (const pointer of Object.keys(provenance).filter(key => key.startsWith(`${place.path}/${protobuf.key}`))) {
          mark(provenance[pointer], 'mapped', 'A proto3 JSON enum union is read as its string values; the UNSPECIFIED sentinel and the int32 wire form are not values.');
        }
      }
      if (Array.isArray(schema.type)) {
        nullable = nullable || schema.type.includes('null');
        const types = schema.type.filter((type: string) => type !== 'null');
        if (types.length === 1) schema = { ...schema, type: types[0] }; else { markField('unmapped', 'Multiple non-null types retained as a union in the hub.'); continue; }
      }
      // s245-m03 (a): a reference wrapped in allOf beside nothing but annotations is that reference (Jira's
      // ApproverDTO.approver -> UserDTO); its $ref sits at /allOf/0/$ref.
      const wrapped = schema.type === 'array' ? (isMap(schema.items) ? wrappedReference(schema.items) : undefined) : wrappedReference(referenceSchema);
      const refAt = wrapped ? '/allOf/0/$ref' : '/$ref';
      let target = targetName(wrapped ?? referenceSchema), many = false;
      if (schema.type === 'array') { many = true; if (isMap(schema.items)) target = targetName(wrapped ?? schema.items); }
      const referenced = target;
      // s244-m03 (#2836): a status reference whose target holds one state enum is this record's lifecycle (A2A's Task.status
      // -> TaskStatus.state). The field is flattened to those states so Stateful binds a real value; the target stays its
      // own draft, its state field included.
      const followed = !many && target && objectNames.has(target) && /^(status|state)$/i.test(field) ? statusStates(target) : undefined;
      if (followed) {
        for (const place of places) mark(provenance[`${place.path}${refAt}`], 'mapped', `Status reference followed to ${target}.${followed.field}; the field holds its ${followed.values.length} states and ${target} stays its own draft.`, 'link');
        schema = { type: 'string', enum: followed.values, ...(typeof schema.description === 'string' ? { description: schema.description } : {}) };
        target = undefined;
      }
      const objectTarget = target && objectNames.has(target);
      let type: string | undefined;
      if (target && objectNames.has(target)) {
        type = many ? 'string[]' : 'string';
        relationships.push({ target, via: field, cardinality: many ? 'one-to-many' : 'many-to-one', label: text(raw.title, field.replace(/_/g, ' ')) });
        for (const place of places) mark(provenance[`${place.path}${many ? '/items' : ''}${refAt}`], 'mapped', `Named schema reference becomes a relationship to ${target}.`, 'link');
      } else if (schema['x-oods-conflict'] || schema.oneOf || schema.anyOf) {
        markField('unmapped', schema['x-oods-conflict'] ?? 'oneOf/anyOf variants retained separately; no variant is selected automatically.'); continue;
      } else if (['string', 'integer', 'number', 'boolean'].includes(schema.type)) type = schema.type === 'string' ? (formats[schema.format] ?? 'string') : schema.type;
      else if (schema.type === 'array' && isMap(schema.items)) {
        const item = effective(schema.items, hub);
        if (['string', 'integer', 'number', 'boolean'].includes(item.type)) type = `${item.type === 'string' ? formats[item.format] ?? 'string' : item.type}[]`;
      }
      if (!type) { markField('unmapped', 'Nested documents, maps and unconstrained fields are retained in the hub; the scalar object editor cannot represent them.'); continue; }
      const validation: MapValue = Object.fromEntries(Object.entries(schema).filter(([key]) => fieldConstraints.has(key)));
      if (schema.type === 'array' && isMap(schema.items) && !objectTarget) validation.items = effective(schema.items, hub);
      if (Array.isArray(schema.enum) && schema.enum.filter((v: unknown) => v !== null).every((v: unknown) => typeof v === 'string')) validation.enum = schema.enum.filter((v: unknown) => v !== null);
      const definition: FieldDefinition = { type: type + (nullable ? '?' : ''), required: (shape.required ?? []).includes(field), description: text(schema.description, '') };
      if (Object.keys(validation).length) definition.validation = validation;
      if (schema.default !== undefined && !objectTarget) definition.default = schema.default;
      if (schema.readOnly === true) definition.readOnly = true;
      if (schema.writeOnly === true) definition.writeOnly = true;
      if (schema.type === 'array' && isMap(schema.items) && !objectTarget) schema = { ...schema, items: effective(schema.items, hub) };
      sampleSchemas[field] = schema;
      if (!schema.writeOnly && !objectTarget) {
        const sampleSchema = { ...schema, ...(nullable ? { type: [schema.type, 'null'] } : {}) };
        for (let i = 0; i < samples.length; i++) {
          const value = sampleValue(sampleSchema, field, i, name);
          if (value !== undefined) Object.defineProperty(samples[i], field, { value, enumerable: true, writable: true });
        }
        if (!samples.some(sample => Object.hasOwn(sample, field))) report.push({ ...fieldOrigin, object: name, kind: 'keyword', outcome: 'unmapped', reason: 'No valid illustrative sample could be generated within the source constraints; sample omitted.' });
      }
      Object.defineProperty(fields, field, { value: definition, enumerable: true });
      markField('mapped', target && objectNames.has(target) ? 'Mapped to a relationship identifier field; referenced object data stays in the related object.' : 'Mapped to an object field; unsupported constraints remain explicitly listed in the report.');
      for (const place of places) {
        for (const key of ['type', 'title', 'description', 'default', 'example', 'examples', 'readOnly', 'writeOnly', ...fieldConstraints]) mark(provenance[`${place.path}/${key}`], 'mapped', 'Retained in the object field contract.');
        if (validation.enum) {
          mark(provenance[`${place.path}/enum`], 'mapped', 'String enumeration becomes field validation.');
          schema.enum.forEach((_v: unknown, i: number) => mark(provenance[`${place.path}/enum/${i}`], 'mapped', 'Enumeration member is retained (nullability is represented by the nullable type).', 'enum'));
        }
      }
      const annotation = schema['x-oods'];
      if (['integer', 'number'].includes(schema.type) && !annotation?.currency) report.push({ ...fieldOrigin, object: name, kind: 'keyword', outcome: 'mapped', reason: `Numeric field ${field} remains a number. At acceptance, objects[].currencies can explicitly bind it to a currency field and optional minorUnits.` });
      if (schema.title || annotation?.label || annotation?.detailGroup || annotation?.semanticType || annotation?.displayLabelField || annotation?.referenceLabelField || annotation?.unit || annotation?.enumLabels || annotation?.primaryKey) semantics[field] = {
        semantic_type: annotation?.semanticType ?? (annotation?.primaryKey ? 'identifier.primary' : 'text.value'), token_mapping: 'tokenMap(text.primary)',
        ui_hints: { ...(isMap(annotation?.enumLabels) ? { enumLabels: annotation.enumLabels } : {}), ...(annotation?.primaryKey ? { primaryKey: true } : {}), ...(schema.title || annotation?.label ? { label: annotation?.label ?? schema.title } : {}), ...(annotation?.detailGroup ? { detail_group: annotation.detailGroup } : {}), ...(annotation?.referenceLabelField ? { referenceLabelField: annotation.referenceLabelField } : {}), ...(annotation?.displayLabelField ? { displayLabelField: annotation.displayLabelField } : {}), ...(annotation?.unit ? { unit: annotation.unit } : {}) },
      };
      if (isMap(annotation?.currency) && typeof annotation.currency.field === 'string') {
        semantics[field] = { semantic_type: 'money.amount', token_mapping: 'tokenMap(text.primary)', ui_hints: { ...semantics[field]?.ui_hints, component: 'CurrencyAmount', currencyField: annotation.currency.field, ...(annotation.currency.minorUnits ? { minorUnits: annotation.currency.minorUnits } : {}) } };
        mark(provenance[`${fieldPath}/x-oods`], 'mapped', 'Explicit currency and unit declaration becomes money semantics.');
      }
      const targetOrigin = followed ? provenance[`/$defs/${escapePointer(referenced!)}/properties/${escapePointer(followed.field)}`] : undefined;
      const enumEvidence = followed && targetOrigin
        ? { ...targetOrigin, pointer: `${targetOrigin.pointer}${followed.protobuf ? `/${followed.protobuf.key}/${followed.protobuf.index}` : ''}/enum`, reason: `The status reference to ${referenced} is followed one step: its ${followed.field} enum supplies the possible states, on this record's ${field} field; lifecycle meaning and initial state require acceptance.` }
        : protobuf
          ? { ...fieldOrigin, pointer: `${fieldOrigin.pointer}/${protobuf.key}/${protobuf.index}/enum`, reason: 'A proto3 JSON enum (string values beside the UNSPECIFIED sentinel and the int32 wire form) supplies possible states; the sentinel is not a state. Lifecycle meaning and initial state require acceptance.' }
          : { ...fieldOrigin, pointer: `${fieldOrigin.pointer}/enum`, reason: 'String enum supplies possible states; lifecycle meaning and initial state require acceptance.' };
      if (Array.isArray(validation.enum) && validation.enum.length > 1 && changeRecord && !namedForState(field)) {
        // s255-m01 (G4): in a record of changes, the kind of change is what happened to another record, not a lifecycle,
        // and no other enum stands in for one: only a field named for the record's own state is its lifecycle.
        const values = validation.enum as string[];
        report.push({ ...fieldOrigin, pointer: enumEvidence.pointer, object: name, kind: 'keyword', outcome: 'unmapped', reason: changeKind(name, field)
          ? `${field} holds the kind of change (${values.slice(0, 6).join(', ')}${values.length > 6 ? ', …' : ''}), not the lifecycle of ${name}: each ${name} record is one change to another record, so no Stateful is proposed from ${field}.`
          : `${field} is not proposed as the lifecycle of ${name}: ${name} is a record of changes, and only a field named for its own state (state, status) is one.` });
      } else if (Array.isArray(validation.enum) && validation.enum.length > 1) {
        // s245-m03 (d): a pending value, not an answer, is the guess for where the record starts (initialStateOf).
        const lifecycle: TraitReference = { name: 'Stateful', fieldBindings: { status: field }, parameters: { states: validation.enum, initialState: initialStateOf(validation.enum, schema.default) } };
        lifecycles.set(field, { trait: lifecycle, evidence: { ...enumEvidence, kind: 'structure' } });
        propose(lifecycle, 'medium', [{ ...enumEvidence, kind: 'structure' }]);
      }
      else if (/^(status|state)$/i.test(field)) propose({ name: 'Stateful', fieldBindings: { status: field }, parameters: {} }, 'weak', [{ ...fieldOrigin, kind: 'name', reason: 'Name alone suggests status; no state values or lifecycle structure were declared.' }]);
    }
    const timestamps = Object.entries(sampleSchemas).filter(([, schema]) => schema.format === 'date-time');
    if (timestamps.length) {
      // A date-time named for an end or a removal is never when the record was created.
      const created = timestamps.find(([field]) => /^created_?at$/i.test(field))
        ?? timestamps.find(([field]) => !/^updated_?at$/i.test(field) && !namedForEnd(field) && !namedForRemoval(field));
      const updated = timestamps.find(([field]) => /^updated_?at$/i.test(field));
      const fieldBindings = Object.fromEntries(Object.keys(loadTrait('Timestampable').schema).map(field => [field, fields[field] ? field : null]));
      fieldBindings.created_at = created?.[0] ?? null;
      fieldBindings.updated_at = updated?.[0] ?? null;
      propose({ name: 'Timestampable', parameters: {}, fieldBindings }, timestamps.some(([, schema]) => schema.readOnly || schema['x-oods']?.generatedTimestamp) ? 'strong' : 'medium', timestamps.map(([field, schema]) => ({
        ...(fieldOrigins(field)[0]?.origin ?? origin), kind: 'structure' as const,
        reason: `date-time format${schema.readOnly ? ' and readOnly' : ''} provides timestamp evidence for ${field}; review the proposed audit role before acceptance.`,
      })));
    }
    const annotations = shape['x-oods'];
    for (const declared of Array.isArray(annotations?.traitProposals) ? annotations.traitProposals : []) {
      if (isMap(declared) && typeof declared.name === 'string') propose({ name: declared.name, parameters: declared.parameters ?? {}, ...(declared.fieldBindings ? { fieldBindings: declared.fieldBindings } : {}) }, declared.evidence.every((e: MapValue) => e.kind === 'name') ? 'weak' : declared.grade, declared.evidence);
    }
    for (const edge of annotations?.relationships ?? []) if (fields[edge.via] && objectNames.has(edge.target) && !relationships.some(item => item.via === edge.via)) relationships.push(edge);
    const edges = relationships.map(edge => ({ target: edge.target, via: edge.via, cardinality: edge.cardinality ?? '' }));
    const originOf = (field: string) => fieldOrigins(field)[0]?.origin ?? origin;
    const stateOrigin = (field: string) => lifecycles.get(field)?.evidence ?? originOf(field);
    // s247-m03: a record of work, one ask to one actor, proposes Assignment on structure (workRecord). Where it fires, the
    // references it binds are not guessed again as an owner or a category tree.
    const work = workRecord(name, fields, edges, originOf, stateOrigin, Object.fromEntries(Object.entries(loadTrait('Assignment').schema).map(([field, definition]) => [field, definition.type])));
    // s248-m03: a record of a grant (a state in force or ended, an end, the agent or app that holds it) proposes Mandate on
    // structure (grantRecord). Where it fires, the references it binds are not guessed again either.
    const grant = grantRecord(name, fields, edges, originOf, stateOrigin, Object.fromEntries(Object.entries(loadTrait('Mandate').schema).map(([field, definition]) => [field, definition.type])));
    // s255-m04 (settled 14): a team's own record of what an assistant or an agent keeps about a person (a person, the text it
    // says and one signal of a memory) proposes Remembered on structure (memoryRecord); its references are not guessed again.
    const remembered = loadTrait('Remembered');
    const memory = work || grant ? undefined : memoryRecord(name, fields, edges, originOf, Object.fromEntries(Object.entries(remembered.schema).map(([field, definition]) => [field, definition.type])),
      (remembered.semantics.origin?.ui_hints?.enumLabels ?? {}) as Record<string, string>,
      shape['x-oods']?.lifecycle?.states ?? proposals.find(proposal => proposal.trait.name === 'Stateful' && proposal.grade === 'strong')?.trait.parameters?.states);
    for (const { field, reason } of memory?.notes ?? []) report.push({ ...originOf(field), object: name, kind: 'keyword', outcome: 'unmapped', reason });
    suggestTraits({ ...shape, title: name }, shape.properties, originOf, propose, (field, reason) => report.push({ ...originOf(field), object: name, kind: 'keyword', outcome: 'unmapped', reason }), new Set([...(work?.claimed ?? []), ...(grant?.claimed ?? []), ...(memory?.claimed ?? [])]));
    /**
     * The record keeps one state of its own (an answer, or its work's), so that enum is its lifecycle, ahead of another
     * that sorts first (Bitbucket's participant: role, then state). A declared lifecycle is never replaced.
     */
    const preferLifecycle = (field: string, why: string) => {
      const lifecycle = proposals.find(proposal => proposal.trait.name === 'Stateful'), chosen = lifecycles.get(field);
      if (!lifecycle || !chosen || lifecycle.grade === 'strong' || lifecycle.trait.fieldBindings?.status === field) return;
      report.push({ ...chosen.evidence, object: name, kind: 'keyword', outcome: 'unmapped', reason: `Alternative Stateful configuration (${String(lifecycle.trait.fieldBindings?.status ?? 'unbound')}) retained as evidence; ${why}, so its lifecycle is ${field}.` });
      lifecycle.trait = chosen.trait; lifecycle.grade = 'medium';
      lifecycle.errors = parameterProblems('Stateful', chosen.trait.parameters ?? {}).map(problem => problem.message); lifecycle.valid = !lifecycle.errors.length;
      if (!lifecycle.evidence.some(item => canonical(item) === canonical(chosen.evidence))) lifecycle.evidence.push(chosen.evidence);
      lifecycle.id = hash(canonical({ name, trait: lifecycle.trait, evidence: lifecycle.evidence })).slice(0, 16);
    };
    if (work) { propose(work.trait, 'medium', work.evidence); preferLifecycle(work.state, 'the record keeps the state of its work'); }
    if (grant) { propose(grant.trait, 'medium', grant.evidence); preferLifecycle(grant.state, 'the record keeps the state of its grant'); }
    if (memory) propose(memory.trait, 'medium', memory.evidence);
    // s245-m03 (c): a table of approvals, one person's answer per row, proposes Decision on structure (approvalRecord).
    // s248-m03: where all three of a grant's facts hold, the grant rule wins over an answer enum's approval reading.
    const approval = grant ? undefined : approvalRecord(fields, edges, originOf, stateOrigin, Object.fromEntries(Object.entries(loadTrait('Decision').schema).map(([field, definition]) => [field, definition.type])));
    if (approval) { propose(approval.trait, 'medium', approval.evidence); preferLifecycle(approval.answer, 'the record keeps one answer'); }
    // s248-m03 (1868): where no record rule chose the state the record keeps, the string enum named status or state is its
    // lifecycle, or failing that one whose name ends so (consentStatus, grant_state), ahead of one that sorts first
    // (GitHub's agent task's creator_type, FDX's durationType). A record's own status wins over a prefixed one: Stripe's
    // Checkout Session keeps status, not payment_status.
    const stateEnums = work || grant || approval ? [] : [...lifecycles.keys()].filter(field => namedForState(field));
    const stateNamed = stateEnums.find(field => /^(status|state)$/i.test(field)) ?? stateEnums[0];
    if (stateNamed) preferLifecycle(stateNamed, `${stateNamed} is named for the record's state`);
    // Acceptance cannot invent facts the source does not supply. View-state traits are deliberately not record data.
    for (const proposal of proposals) if (hasTrait(proposal.trait.name)) {
      const trait = loadTrait(proposal.trait.name);
      if (trait.trait.tags?.includes('list-behavior')) continue;
      proposal.trait.fieldBindings = { ...Object.fromEntries(Object.keys(trait.schema).map(field => [field, fields[field] ? field : null])), ...proposal.trait.fieldBindings };
      proposal.id = hash(canonical({ name, trait: proposal.trait, evidence: proposal.evidence })).slice(0, 16);
      proposal.effects = `Acceptance binds ${proposal.trait.name} to the declared source fields and omits canonical fields with null bindings. ${Object.values(proposal.trait.fieldBindings).some(Boolean) ? 'Review the bindings and audit roles.' : 'No source fields implement this trait yet; acceptance contributes no record views.'} No trait is applied to this draft.`;
    }
    // s255-m04: how a memory was made always shows. Bound to the source's own field, acceptance also writes how each value
    // reads; kept as the trait's own field, it reads "Not known", since the source does not say.
    const memoryProposal = memory && proposals.find(proposal => proposal.trait.name === 'Remembered');
    if (memory && memoryProposal) {
      if (memory.removal) memoryProposal.effects += ` A memory with ${memory.removal} set shows no words, as one in a removal state does.`;
      // Where the source does not say how a memory was made, the trait keeps its own field: no binding, so it reads "Not known".
      // s255-m05 (the fresh read): so do what removing a memory would leave and what remains once it is removed, which
      // always show and read "Not reported" where the store says nothing.
      const bindings = memoryProposal.trait.fieldBindings;
      const kept = bindings ? [...(!memory.semantics && !fields.origin ? ['origin'] : []), ...['removing_leaves', 'remains'].filter(field => bindings[field] === null && !fields[field])] : [];
      for (const field of kept) delete bindings![field];
      if (kept.length) memoryProposal.id = hash(canonical({ name, trait: memoryProposal.trait, evidence: memoryProposal.evidence })).slice(0, 16);
      const origin = memoryProposal.trait.fieldBindings?.origin;
      if (memory.semantics && origin && memory.semantics[origin]) {
        memoryProposal.semantics = memory.semantics;
        memoryProposal.effects += ` Acceptance also labels ${origin}'s values as how a memory was made: ${memory.mapping!.map(([value, made]) => `${value} reads "${made ? (memory.semantics![origin]!.ui_hints!.enumLabels as Record<string, string>)[value] : 'Not known'}"`).join(', ')}.`;
      } else memoryProposal.effects += ' The source does not say how a memory was made, so how it was made reads "Not known".';
      const unsaid = ['removing_leaves', 'remains'].filter(field => kept.includes(field));
      if (unsaid.length) memoryProposal.effects += ` It does not say ${unsaid.length === 2 ? 'what removing a memory would leave or what remains once it is removed, so those read' : unsaid[0] === 'remains' ? 'what remains once a memory is removed, so that reads' : 'what removing a memory would leave, so that reads'} "Not reported".`;
    }
    const prose = (field: string) => /^(description|summary|notes?|memo|comments?|body|details|bio|remarks)$/i.test(field)
      || /\.(text|body|content|summary|description)$/.test(semantics[field]?.semantic_type ?? '')
      || samples.some(row => typeof row[field] === 'string' && (String(row[field]).length > 100 || /[.!?]\s+\S/.test(String(row[field]))));
    // s255-m04 (settled 6): a memory is never named by its words, so where the memory rule binds them they name no record.
    const memoryWords = memory?.trait.fieldBindings?.words ?? undefined;
    const plain = (field: string) => field !== memoryWords && fields[field].type.replace(/\?$/, '') === 'string' && !sampleSchemas[field]?.format
      && !sampleSchemas[field]?.enum && !sampleSchemas[field]?.pattern && !/^(currency|currency_?code|ccy|locale|language|status|state)$/i.test(field) && !identifierField(field) && !relationships.some(edge => edge.via === field) && !prose(field);
    const declaredTitle = typeof annotations?.titleField === 'string' && fields[annotations.titleField] && annotations.titleField !== memoryWords ? annotations.titleField : undefined;
    const title = declaredTitle && !prose(declaredTitle) ? declaredTitle
      : Object.keys(fields).find(field => isMailboxAddress(name, field) && ['string', 'email'].includes(fields[field].type.replace(/\?$/, '')))
        ?? Object.keys(fields).find(field => plain(field) && /^(name|title|label|display_?name|subject|headline|handle)$/i.test(field))
        ?? Object.keys(fields).find(field => plain(field) && [name.toLowerCase(), name.toLowerCase().replace(/s$/, '')].some(prefix => ['name', 'title', 'label'].some(suffix => field.replace(/_/g, '').toLowerCase() === prefix + suffix)))
        ?? Object.keys(fields).find(field => plain(field) && sampleSchemas[field]?.['x-oods']?.unique)
        ?? Object.keys(fields).find(field => plain(field) && fields[field].required)
        ?? Object.keys(fields).find(field => sampleSchemas[field]?.['x-oods']?.primaryKey && !['uuid', 'date', 'date-time'].includes(sampleSchemas[field]?.format))
        ?? Object.keys(fields).find(field => identifierField(field) && !relationships.some(edge => edge.via === field) && !['uuid', 'date', 'date-time'].includes(sampleSchemas[field]?.format))
        ?? Object.keys(fields).find(field => sampleSchemas[field]?.['x-oods']?.primaryKey && !['date', 'date-time'].includes(sampleSchemas[field]?.format))
        ?? Object.keys(fields).find(field => identifierField(field));
    if (title && fields[title]) semantics[title] = { ...semantics[title], semantic_type: (/^(integer|number)\??$/.test(fields[title].type) || identifierField(title)) ? `object.${name}.number` : 'text.label', token_mapping: 'tokenMap(text.primary)' };
    const summary = annotations?.summaryField ?? (declaredTitle && prose(declaredTitle) ? declaredTitle : undefined);
    if (summary && fields[summary]) semantics[summary] = { ...semantics[summary], semantic_type: 'text.summary', token_mapping: 'tokenMap(text.secondary)' };
    const supportedContexts = ['list', 'detail', ...(shape.readOnly || annotations?.readOnly || Object.values(fields).every(field => field.readOnly) ? [] : ['form']), ...(annotations?.lifecycle || annotations?.history ? ['timeline'] : [])];
    if (!Object.keys(fields).length) { objectNames.delete(name); mark(origin, 'unmapped', 'No fields can be projected without choosing a variant or inventing a scalar conversion.', 'schema'); continue; }
    const definition = normalizeObjectDocument({ object: { name, version: '1.0.0', domain: 'imported', description: text(shape.description, `Imported ${hub['x-oods'].sourceNames[name]} schema. Samples without source examples are illustrative.`) }, schema: fields, traits: [], semantics, relationships, samples,
      metadata: { supportedContexts, ...(annotations?.listColumns ? { listColumns: annotations.listColumns.filter((column: MapValue) => fields[column.field]) } : {}), references: [`${origin.file}#${origin.pointer}`] } });
    for (const proposal of proposals) if (proposal.valid) {
      try { composeObject({ ...definition, traits: [proposal.trait] }); }
      catch (error) { proposal.valid = false; proposal.errors.push((error as Error).message); }
    }
    // Exercise the same composition and field-contract materialization as object.validate before issuing a draft.
    const composed = composeObject(definition);
    populateObjectSchema({ version: '2026.02', screens: [{ id: 'import-shape', component: 'Stack' }] } as UiSchema, composed.schema, composed.semantics, composed.traits, composed.samples);
    mark(origin, 'mapped', `Drafted an object with ${supportedContexts.join(', ')} contexts; no traits applied.`, 'schema');
    for (const key of ['type', 'properties', 'required', 'allOf', 'title', 'description']) mark(provenance[`${base}/${key}`], 'mapped', 'Projected into the object definition.');
    drafts.push({ name, sourceName: hub['x-oods'].sourceNames[name], origin, definition, yaml: '', proposals: proposals.sort((a, b) => a.id < b.id ? -1 : 1), dependencies: [] });
  }
  // Remove edges to schemas which turned out to have no representable fields, with an explicit report outcome.
  const drafted = new Set(drafts.map(draft => draft.name));
  for (const draft of drafts) {
    draft.definition.relationships = (draft.definition.relationships ?? []).filter(edge => {
      if (drafted.has(edge.target)) return true;
      for (const entry of report) if (entry.object === draft.name && entry.kind === 'link' && entry.reason.includes(edge.target)) { entry.outcome = 'unmapped'; entry.reason = `Target ${edge.target} has no projectable object; identifier field retained, relationship not registered.`; }
      return false;
    });
    for (const edge of draft.definition.relationships) {
      const target = drafts.find(item => item.name === edge.target)!;
      const id = recordKeyField(target.definition)!;
      for (const [i, row] of (draft.definition.samples ?? []).entries()) {
        const rows = target.definition.samples ?? [];
        const offset = rows.length > 1 ? 1 + parseInt(hash(`${draft.name}:${edge.via}:${edge.target}`).slice(0, 8), 16) % (rows.length - 1) : 0;
        const value = rows[(i + offset) % rows.length]?.[id];
        if (value !== undefined) row[edge.via] = draft.definition.schema[edge.via].type.replace(/\?$/, '').endsWith('[]') ? [String(value)] : /^integer|^number/.test(draft.definition.schema[edge.via].type) ? Number(value) : String(value);
      }
    }
    draft.dependencies = [...new Set(draft.definition.relationships.map(edge => edge.target))].sort();
    const annotations = hub.$defs[draft.name]['x-oods'] ?? {};
    const proposalPath = `/$defs/${draft.name}/x-oods/traitProposals`;
    annotations.traitProposals = draft.proposals.map(p => ({ ...p.trait, grade: p.grade, evidence: p.evidence }));
    hub.$defs[draft.name]['x-oods'] = annotations;
    provenance[`/$defs/${draft.name}/x-oods`] ??= draft.origin;
    walk(annotations.traitProposals, (_value, pointer) => { provenance[pointer] ??= draft.proposals[Number(pointer.slice(proposalPath.length + 1).split('/')[0])]?.evidence[0] ?? draft.origin; }, proposalPath);
    draft.yaml = dump(JSON.parse(canonical(draft.definition)), { noRefs: true, sortKeys: true, lineWidth: 120 });
    const checked = validateDefinition(draft.yaml, [...drafted]);
    if (!checked.valid) throw new Error(`Draft ${draft.name} does not validate: ${checked.errors.map(error => error.message).join('; ')}`);
  }
  for (const entry of report) if (!entry.object) {
    const owner = drafts.filter(draft => entry.file === draft.origin.file && (entry.pointer === draft.origin.pointer || entry.pointer.startsWith(draft.origin.pointer + '/'))).sort((a, b) => b.origin.pointer.length - a.origin.pointer.length)[0];
    if (owner) entry.object = owner.name;
  }
  proposeLists(drafts, hub, report);
  const ordered = dependencyOrder(drafts);
  const counts = { total: report.length, mapped: 0, proposed: 0, unmapped: 0, fields: 0, mappedFields: 0 };
  for (const entry of report) { counts[entry.outcome]++; if (entry.kind === 'property') { counts.fields++; if (entry.outcome === 'mapped') counts.mappedFields++; } }
  return { ...normalized, ...ordered, counts };
}
