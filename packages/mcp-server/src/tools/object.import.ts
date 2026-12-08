import { refuseMovedAction, requireAction } from './action-moves.js';
/** File-only drafting is staged separately; only explicit apply mutates accepted team definitions. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { dump } from 'js-yaml';
import { writeCanonical, hashStagedFile } from '../importer/staging-json.js';
import { draftSource, type Draft, type ImportResult } from '../importer/draft.js';
import { canonical, escapePointer, hash, isMap, ImportProblem, type SourceInput } from '../importer/source.js';
import { listObjects, loadObject, normalizeObjectDocument, objectEntry, userObjectsFolder } from '../objects/object-loader.js';
import { relatedShape, shapeOfDefinition } from '../compose/related-records.js';
import { composeObject } from '../objects/trait-composer.js';
import { sourceNames } from '../objects/related-lists.js';
import { withDefinitionWrite } from '../objects/definition-write.js';
import type { ObjectDefinition } from '../objects/types.js';
import { ToolError } from '../errors/tool-error.js';
import { supportsContext } from '../objects/supported-contexts.js';
import { OBJECT_CONTEXTS, validateDefinition } from './object.validate.js';
import { reloadDefinitions } from './object.register.js';
import { handle as compose } from './design.compose.js';

export type ObjectImportInput =
  | { action: 'draft'; source: SourceInput }
  | { action: 'show'; importId: string; object: string }
  | { action: 'apply'; importId: string; objects: Array<{ name: string; proposals?: string[]; currencies?: Record<string, { field: string; minorUnits?: number }> }>; overwrite?: boolean; confirmShipped?: string[] };
type Selection = Extract<ObjectImportInput, { action: 'apply' }>['objects'][number];
type Currencies = NonNullable<Selection['currencies']>;
type Difference = { kept: string[]; gone: string[]; open: string[] };
type Edits = { edits: string[]; editsTruncated?: boolean };
type Replacement = Edits & { traits: string[]; lists: string[]; currencies: string[]; previous?: string };
export type ImportDiff = Edits & {
  name: string;
  status: 'new' | 'changed' | 'unchanged';
  fields: { added: string[]; removed: string[]; changed: string[] };
  screens: string[];
  traitsChanged: boolean;
  relationshipsChanged: boolean;
  traitFields?: string[];
  lists?: Difference & { overwrite?: string };
  traits: Difference;
  keep: { proposals: string[]; currencies?: Currencies };
  overwrite?: string;
};
const contexts = ['list', 'detail', 'form'] as const;

function stagingRoot(): string {
  // A configurable Foundry home supports portable installations; the launcher/user decides it, never the source input.
  return path.join(path.resolve(process.env.OODS_FOUNDRY_HOME || path.join(os.homedir(), '.oods-foundry')), 'imports');
}
function stagedPath(importId: string): string {
  if (!/^import-[a-f0-9]{64}$/.test(importId)) throw new ToolError('OODS-V220', 'Invalid import id; use the id returned by draft.');
  return path.join(stagingRoot(), importId);
}
function stage(result: ImportResult): { importId: string; directory: string } {
  fs.mkdirSync(stagingRoot(), { recursive: true, mode: 0o700 });
  const partial = fs.mkdtempSync(path.join(stagingRoot(), '.partial-'));
  try {
    fs.mkdirSync(path.join(partial, 'objects'));
    for (const draft of result.drafts) fs.writeFileSync(path.join(partial, 'objects', `${draft.name}.object.yaml`), draft.yaml, { mode: 0o600 });
    const files = {
      hub: writeCanonical(path.join(partial, 'hub.json'), result.hub),
      report: writeCanonical(path.join(partial, 'report.json'), { counts: result.counts, elements: result.report }),
    };
    fs.writeFileSync(path.join(partial, 'order.json'), canonical({ objects: result.drafts.map(draft => draft.name), cycles: result.cycles }), { mode: 0o600 });
    const digest = writeCanonical(path.join(partial, 'import.json'), { storageVersion: 2, files, contentHash: result.contentHash, counts: result.counts, cycles: result.cycles, drafts: result.drafts });
    const importId = `import-${digest}`, directory = stagedPath(importId);
    if (fs.existsSync(directory)) {
      if (fs.lstatSync(directory).isSymbolicLink() || hashStagedFile(path.join(directory, 'import.json')) !== digest
        || hashStagedFile(path.join(directory, 'hub.json')) !== files.hub || hashStagedFile(path.join(directory, 'report.json')) !== files.report) throw new ToolError('OODS-V220', 'Existing staging content failed its hash check; draft into a clean Foundry home.');
    } else fs.renameSync(partial, directory);
    return { importId, directory };
  } finally { fs.rmSync(partial, { recursive: true, force: true }); }
}
function read(importId: string, includeReport = false): Pick<ImportResult, 'drafts' | 'report'> {
  const directory = stagedPath(importId);
  // An unknown id is the caller's to fix; say so without a filesystem error or the home folder's path.
  if (!fs.existsSync(directory)) throw new ToolError('OODS-V220', `No staged import ${importId}. Run draft again; the same source gives the same id.`);
  try {
    if (fs.lstatSync(directory).isSymbolicLink()) throw new Error('staging folder is a symbolic link');
    const file = path.join(directory, 'import.json');
    if (hashStagedFile(file) !== importId.slice(7)) throw new Error('content hash mismatch');
    const imported = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (imported.storageVersion === 2) {
      for (const name of ['hub', 'report']) if (hashStagedFile(path.join(directory, `${name}.json`)) !== imported.files[name]) throw new Error(`${name} content hash mismatch`);
      imported.report = includeReport ? JSON.parse(fs.readFileSync(path.join(directory, 'report.json'), 'utf8')).elements : [];
    }
    return imported;
  } catch (error) { throw new ToolError('OODS-V220', `Cannot read staged import ${importId}: ${(error as Error).message}. Run draft again.`); }
}

/** A paired inverse navigation is now rendered as matching rows, including in the sample data. */
function removeInverse(definition: ObjectDefinition, field: string) {
  delete definition.schema[field];
  delete definition.semantics[field];
  definition.relationships = definition.relationships?.filter(edge => edge.via !== field);
  for (const sample of definition.samples ?? []) delete sample[field];
  if (definition.metadata.listColumns) definition.metadata.listColumns = definition.metadata.listColumns.filter(column => column.field !== field);
}

const same = (one: unknown, other: unknown) => canonical(one) === canonical(other);
const validCurrency = (definition: ObjectDefinition, amount: string, currency: Currencies[string]) =>
  Object.hasOwn(definition.schema, amount) && /^(integer|number)\??$/.test(definition.schema[amount]!.type)
  && Object.hasOwn(definition.schema, currency.field) && /^string\??$/.test(definition.schema[currency.field]!.type)
  && (currency.minorUnits === undefined || Number.isInteger(currency.minorUnits) && currency.minorUnits > 0);

/** The same construction drives the overwrite and the comparison, with no writes. */
function build(draft: Draft, selection: Selection): ObjectDefinition {
  const definition: ObjectDefinition = structuredClone(draft.definition);
  for (const [amount, currency] of Object.entries(selection.currencies ?? {})) {
    if (!validCurrency(definition, amount, currency)) {
      throw new ToolError('OODS-V220', `Invalid currency declaration for ${draft.name}.${amount}: choose a numeric amount and a string currency field, with positive integer minorUnits if needed.`);
    }
    definition.semantics[amount] = { semantic_type: 'money.amount', token_mapping: 'tokenMap(text.primary)',
      ui_hints: { ...definition.semantics[amount]?.ui_hints, component: 'CurrencyAmount', currencyField: currency.field,
        ...(currency.minorUnits !== undefined ? { minorUnits: currency.minorUnits } : {}) } };
  }
  const ids = new Set(selection.proposals ?? []);
  if (ids.size !== (selection.proposals ?? []).length) throw new ToolError('OODS-V220', `Repeated proposal for ${draft.name}.`);
  for (const id of ids) {
    const listProposal = draft.lists?.find(proposal => proposal.id === id);
    if (listProposal) {
      if (!listProposal.valid) throw new ToolError('OODS-V220', `Proposal ${id} is invalid: ${listProposal.errors.join(' ')}`);
      const { list } = listProposal;
      const lists = definition.metadata.relatedLists ??= [];
      if (lists.some(prior => prior.id === list.id)) throw new ToolError('OODS-V220', `The list id ${list.id} is already taken on ${draft.name}.`);
      lists.push(structuredClone(list));
      if (listProposal.backSide) removeInverse(definition, listProposal.backSide);
      continue;
    }
    const proposal = draft.proposals.find(p => p.id === id);
    if (!proposal || !proposal.valid) throw new ToolError('OODS-V220', `Proposal ${id} for ${draft.name} is missing or invalid; review show before accepting it.`);
    if (definition.traits.some(trait => trait.name === proposal.trait.name)) throw new ToolError('OODS-V220', `Two accepted proposals configure ${proposal.trait.name} on ${draft.name}; choose one.`);
    definition.traits.push(structuredClone(proposal.trait));
    // s255-m04: the labels a proposal writes beside its trait (Remembered: how the source's own origin values read).
    for (const [field, mapping] of Object.entries(proposal.semantics ?? {})) {
      definition.semantics[field] = { ...definition.semantics[field], ...mapping, ui_hints: { ...definition.semantics[field]?.ui_hints, ...mapping.ui_hints } };
    }
  }
  if (definition.traits.some(trait => ['Stateful', 'Supersedable', 'Auditable', 'Timestampable'].includes(trait.name.split('/').pop()!)) && !definition.metadata.supportedContexts?.includes('timeline')) definition.metadata.supportedContexts?.push('timeline');
  // s255-m04: an accepted Remembered makes the record a memory as Foundry shows one: read-only (your product's store writes
  // it, so it composes no form, and so no workflow, Edit or Delete, as the shipped Memory composes none), and shown on a
  // card too, where its words, how it was made and who keeps it show.
  if (definition.traits.some(trait => trait.name.split('/').pop() === 'Remembered') && definition.metadata.supportedContexts) {
    definition.metadata.supportedContexts = definition.metadata.supportedContexts.filter(context => context !== 'form');
    if (!definition.metadata.supportedContexts.includes('card')) definition.metadata.supportedContexts.push('card');
  }
  return normalizeObjectDocument(definition as unknown as Record<string, unknown>);
}

function declaredCurrencies(definition: ObjectDefinition): Currencies {
  return Object.fromEntries(Object.entries(definition.semantics).flatMap(([name, semantic]) => {
    const hints = semantic.ui_hints;
    if (hints?.component !== 'CurrencyAmount' || typeof hints.currencyField !== 'string') return [];
    return [[name, { field: hints.currencyField, ...(typeof hints.minorUnits === 'number' ? { minorUnits: hints.minorUnits } : {}) }]];
  }));
}

function editedPaths(before: ObjectDefinition, after: ObjectDefinition, losesTrait: boolean): Edits {
  const edits: string[] = [];
  const walk = (prior: unknown, next: unknown, pointer: string): void => {
    if (edits.length > 40 || pointer === '/traits' || pointer === '/metadata/relatedLists'
      || (losesTrait && pointer === '/metadata/supportedContexts') || same(prior, next)) return;
    if (!isMap(prior) || !isMap(next)) { edits.push(pointer); return; }
    for (const key of Object.keys(prior).sort()) walk(prior[key], next[key], `${pointer}/${escapePointer(key)}`);
  };
  walk(before, after, '');
  return { edits: edits.slice(0, 40), ...(edits.length > 40 ? { editsTruncated: true } : {}) };
}

function replacement(prior: ObjectDefinition, written: ObjectDefinition): Replacement {
  const traits = prior.traits.filter(trait => !written.traits.some(next => same(trait, next))).map(trait => trait.name);
  const remaining = declaredCurrencies(written);
  const currencies = Object.entries(declaredCurrencies(prior)).filter(([field, value]) => !same(value, remaining[field])).map(([field]) => field);
  const lists = (prior.metadata.relatedLists ?? []).filter(list => !written.metadata.relatedLists?.some(next => same(list, next))).map(list => list.id);
  return { traits, lists, currencies, ...editedPaths(prior, written, traits.length > 0) };
}

export function diffDraft(draft: Draft): ImportDiff {
  const existing = objectEntry(draft.name);
  const prior = existing ? loadObject(draft.name) : undefined;
  const registeredLists = prior?.metadata.relatedLists ?? [];
  const offeredLists = (draft.lists ?? []).filter(proposal => proposal.valid);
  const keptLists = registeredLists.map(list => offeredLists.find(proposal => same(proposal.list, list))).filter(proposal => proposal !== undefined) as typeof offeredLists;
  const lists = {
    kept: keptLists.map(proposal => proposal.list.id),
    gone: registeredLists.filter(list => !keptLists.some(proposal => same(proposal.list, list))).map(list => list.id),
    open: offeredLists.filter(proposal => !keptLists.includes(proposal)).map(proposal => proposal.list.id),
    ...(registeredLists.length ? { overwrite: 'Overwriting this object drops any registered list you do not accept again.' } : {}),
  };
  const offeredTraits = draft.proposals.filter(proposal => proposal.valid);
  const registeredTraits = prior?.traits ?? [];
  const keptTraits = registeredTraits.map(trait => offeredTraits.find(proposal => same(proposal.trait, trait))).filter(proposal => proposal !== undefined) as typeof offeredTraits;
  const traits = {
    kept: keptTraits.map(proposal => proposal.trait.name),
    gone: registeredTraits.filter(trait => !keptTraits.some(proposal => same(proposal.trait, trait))).map(trait => trait.name),
    open: [...new Set(offeredTraits.filter(proposal => !keptTraits.includes(proposal)).map(proposal => proposal.trait.name))],
  };
  const baseCurrencies = declaredCurrencies(draft.definition);
  const currencies = prior ? Object.fromEntries(Object.entries(declaredCurrencies(prior)).filter(([field, value]) =>
    !same(value, baseCurrencies[field]) && validCurrency(draft.definition, field, value))) : {};
  const keep = { proposals: [...keptTraits, ...keptLists].map(proposal => proposal.id),
    ...(Object.keys(currencies).length ? { currencies } : {}) };
  const listDiff = registeredLists.length || offeredLists.length ? { lists } : {};
  const draftContexts = draft.definition.metadata.supportedContexts ?? contexts;
  if (!prior) return { name: draft.name, status: 'new', fields: { added: Object.keys(draft.definition.schema).sort(), removed: [], changed: [] },
    screens: [...draftContexts], traitsChanged: false, relationshipsChanged: !!draft.dependencies.length, ...listDiff, traits, keep, edits: [] };
  const expected = build(draft, { name: draft.name, ...keep });
  const before = composeObject(prior), after = composeObject(expected);
  const oldFields = before.schema, newFields = after.schema;
  const traitFields = Object.keys(oldFields).filter(field => !Object.hasOwn(prior.schema, field) && !Object.hasOwn(newFields, field)).sort();
  const fields = {
    added: Object.keys(newFields).filter(field => !Object.hasOwn(oldFields, field)).sort(),
    removed: Object.keys(oldFields).filter(field => !Object.hasOwn(newFields, field) && !traitFields.includes(field)).sort(),
    changed: Object.keys(newFields).filter(field => Object.hasOwn(oldFields, field)
      && !same([oldFields[field], before.semantics[field]], [newFields[field], after.semantics[field]])).sort(),
  };
  const traitsChanged = traits.gone.length > 0;
  const relationshipsChanged = !same(prior.relationships ?? [], expected.relationships ?? []);
  const edits = editedPaths(prior, expected, traitsChanged);
  const changed = !same(prior, expected);
  const drops = keep.proposals.length || keep.currencies || traitsChanged || lists.gone.length || edits.edits.length;
  const overwrite = existing?.source === 'user' && drops
    ? `Overwriting rebuilds ${draft.name} from this draft and the proposals you accept. Pass the values under keep to retain earlier choices. Values under edits are replaced.`
    : undefined;
  return { name: draft.name, status: changed ? 'changed' : 'unchanged', fields,
    screens: changed ? [...new Set([...(prior.metadata.supportedContexts ?? contexts), ...draftContexts])] : [],
    traitsChanged, relationshipsChanged, traitFields, ...listDiff, traits, keep, ...edits, ...(overwrite ? { overwrite } : {}) };
}

function preservePrevious(importId: string, name: string, bytes: Buffer): string {
  const directory = path.join(stagedPath(importId), 'replaced');
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  if (fs.lstatSync(directory).isSymbolicLink()) throw new Error('Replacement receipts must stay under the staged import.');
  const file = path.join(directory, `${name}-${hash(bytes).slice(0, 12)}.object.yaml`);
  try { fs.writeFileSync(file, bytes, { flag: 'wx', mode: 0o600 }); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST' || fs.lstatSync(file).isSymbolicLink()
      || !fs.readFileSync(file).equals(bytes) || (fs.statSync(file).mode & 0o777) !== 0o600) throw error;
  }
  return file;
}

async function apply(input: Extract<ObjectImportInput, { action: 'apply' }>, imported: Pick<ImportResult, 'drafts' | 'report'>) {
  return withDefinitionWrite(async () => {
    reloadDefinitions();
    const folder = userObjectsFolder();
    if (!folder) throw new ToolError('OODS-N023', 'Set OODS_OBJECTS_DIR before applying an import.');
    if (!input.objects?.length) throw new ToolError('OODS-V220', 'Accept at least one named object explicitly.');
    const selected = new Map(input.objects.map(selection => [selection.name, selection]));
    if (selected.size !== input.objects.length) throw new ToolError('OODS-V220', 'An object may be accepted only once in a batch.');
    const drafts = imported.drafts.filter(draft => selected.has(draft.name));
    if (drafts.length !== selected.size) throw new ToolError('OODS-V220', 'An accepted object is not in this import. Use show and the staged order.json.');
    const available = [...new Set([...listObjects(), ...selected.keys()])];
    const incoming = new Map<string, ObjectDefinition>();
    const writes: Array<{ name: string; file: string; yaml: string; previous?: Buffer; replaced?: Replacement }> = [];
    for (const draft of drafts) {
      const selection = selected.get(draft.name)!;
      const existing = objectEntry(draft.name);
      const prior = existing?.source === 'user' ? loadObject(draft.name) : undefined;
      for (const id of selection.proposals ?? []) {
        const proposal = draft.lists?.find(item => item.id === id && item.valid);
        if (!proposal) continue;
        const missing = proposal.list.sources.flatMap(source => sourceNames(source.from)).find(name => !available.includes(name));
        if (missing) throw new ToolError('OODS-V220', `Proposal ${id} lists ${missing}, which this call does not accept and no registered object provides.`);
        const previous = prior?.metadata.relatedLists?.find(list => list.id === proposal.list.id);
        if (previous && !same(previous, proposal.list)) throw new ToolError('OODS-V220', `The list id ${proposal.list.id} is already taken on ${draft.name}.`);
      }
      const definition = build(draft, selection);
      const yaml = dump(definition, { noRefs: true, sortKeys: true, lineWidth: 120 });
      incoming.set(draft.name, definition);
      if ((existing?.source === 'shipped' || existing?.replaces) && !input.confirmShipped?.includes(draft.name)) throw new ToolError('OODS-C006', `Accepting ${draft.name} replaces a shipped object. Name it in confirmShipped to confirm this specific replacement.`, { name: draft.name });
      const own = existing?.source === 'user' ? existing.file : undefined;
      if (own && !input.overwrite) throw new ToolError('OODS-C004', `${draft.name} is already registered by your team; pass overwrite: true to replace it.`);
      const file = own ?? path.join(folder, `${draft.name}.object.yaml`);
      if (fs.existsSync(file) && (!own || fs.lstatSync(file).isSymbolicLink())) throw new ToolError('OODS-C004', `Refusing occupied or symbolic-link target ${file}.`);
      writes.push({ name: draft.name, file, yaml, ...(own && prior ? { previous: fs.readFileSync(file), replaced: replacement(prior, definition) } : {}) });
    }
    const lookup = (name: string) => {
      const definition = incoming.get(name);
      return definition ? shapeOfDefinition(definition, composeObject(definition)) : relatedShape(name);
    };
    for (const write of writes) {
      const checked = validateDefinition(write.yaml, available, lookup);
      if (!checked.valid) throw new ToolError('OODS-V220', `${write.name} was not applied: ${checked.errors.map(error => error.message).join(' ')}`, { errors: checked.errors });
    }
    // Every validation above finishes before the first definition changes. Snapshot exact bytes for rollback.
    const changed: typeof writes = [];
    const checks: Array<{ name: string; contexts: string[]; replaced?: Replacement }> = [];
    try {
      for (const write of writes) {
        const partial = `${write.file}.import-partial-${process.pid}`;
        try { fs.writeFileSync(partial, write.yaml, { flag: 'wx' }); fs.renameSync(partial, write.file); changed.push(write); }
        finally { fs.rmSync(partial, { force: true }); }
      }
      reloadDefinitions();
      for (const write of writes) {
        const definition = loadObject(write.name);
        const supported = (definition.metadata.supportedContexts ?? [...contexts]).filter(context => OBJECT_CONTEXTS.includes(context as typeof OBJECT_CONTEXTS[number]));
        if (supportsContext(definition, 'workflow')) supported.push('workflow');
        for (const context of supported) {
          const result = await compose({ object: write.name, context: context as typeof OBJECT_CONTEXTS[number] | 'workflow', options: { transient: true } });
          if (result.status !== 'ok') throw new Error(`${write.name}/${context}: ${(result.errors ?? []).map(error => error.message).join('; ')}`);
        }
        checks.push({ name: write.name, contexts: supported, ...(write.replaced ? {
          replaced: { ...write.replaced, previous: preservePrevious(input.importId, write.name, write.previous!) },
        } : {}) });
      }
    } catch (error) {
      const restoreErrors: string[] = [];
      for (const write of [...changed].reverse()) {
        try { if (write.previous !== undefined) fs.writeFileSync(write.file, write.previous); else fs.rmSync(write.file, { force: true }); }
        catch (restoreError) { restoreErrors.push(`${write.file}: ${(restoreError as Error).message}`); }
      }
      reloadDefinitions();
      throw new ToolError('OODS-V220', `Import failed: ${(error as Error).message}. ${restoreErrors.length ? `Rollback needs attention: ${restoreErrors.join('; ')}` : 'Every previous definition was restored; no object was applied.'}`, { rollbackComplete: !restoreErrors.length, restoreErrors });
    }
    return { action: 'apply' as const, importId: input.importId, applied: checks, count: checks.length };
  });
}

async function execute(input: ObjectImportInput) {
  try {
    if (input.action === 'draft') {
      const result = draftSource(input.source);
      const staged = stage(result);
      const diffs = result.drafts.map(diffDraft);
      const dropsOnOverwrite = diffs.filter(diff => diff.overwrite).map(diff => diff.name).slice(0, 30);
      // Full data is staged; replies stay bounded even for enterprise specs with thousands of schemas.
      fs.writeFileSync(path.join(staged.directory, 'diff.json'), canonical(diffs), { mode: 0o600 });
      const summary = {
        action: 'draft' as const, ...staged, contentHash: result.contentHash, counts: result.counts, objectCount: result.drafts.length,
        objects: result.drafts.slice(0, 80).map(draft => draft.name), objectsTruncated: result.drafts.length > 80,
        // s255-m01: a table the SQL reader could not parse is not drafted; the reply names it, not only report.json.
        ...(result.unread?.length ? { tablesNotRead: result.unread.slice(0, 80), ...(result.unread.length > 80 ? { tablesNotReadTruncated: true } : {}) } : {}),
        shippedClashes: result.drafts.filter(draft => { const entry = objectEntry(draft.name); return entry?.source === 'shipped' || !!entry?.replaces; }).map(draft => draft.name).slice(0, 30),
        diff: { new: diffs.filter(d => d.status === 'new').length, changed: diffs.filter(d => d.status === 'changed').length, unchanged: diffs.filter(d => d.status === 'unchanged').length, file: path.join(staged.directory, 'diff.json'), ...(dropsOnOverwrite.length ? { dropsOnOverwrite } : {}) },
        proposalLists: result.drafts.reduce((sum, draft) => sum + (draft.lists?.length ?? 0), 0),
        proposalTraits: {} as Record<string, number>, proposalGrades: { strong: 0, medium: 0, weak: 0 }, cycleCount: result.cycles.length,
        files: { hub: 'hub.json', report: 'report.json', order: 'order.json', objects: 'objects/' },
      };
      for (const proposal of result.drafts.flatMap(draft => draft.proposals)) { summary.proposalGrades[proposal.grade]++; summary.proposalTraits[proposal.trait.name] = (summary.proposalTraits[proposal.trait.name] ?? 0) + 1; }
      return summary;
    }
    const imported = read(input.importId, input.action === 'show');
    if (input.action === 'show') {
      const draft = imported.drafts.find(d => d.name === input.object);
      if (!draft) throw new ToolError('OODS-N005', `${input.object} is not in this import.`);
      return { action: 'show' as const, importId: input.importId, name: draft.name, yaml: draft.yaml, proposals: draft.proposals, lists: draft.lists ?? [],
        unmapped: imported.report.filter(entry => entry.object === draft.name && entry.outcome === 'unmapped'), diff: diffDraft(draft) };
    }
    if (input.action === 'apply') return await apply(input, imported);
    throw new ToolError('OODS-V220', 'Choose draft, show or apply.');
  } catch (error) {
    if (error instanceof ToolError) throw error;
    throw new ToolError('OODS-V220', `Object import failed: ${(error as Error).message}`, error instanceof ImportProblem ? { code: error.code, origin: error.origin } : undefined);
  }
}

export async function handle(input: ObjectImportInput) {
  refuseMovedAction('object.import', input);
  return execute(input);
}

export async function readHandle(input: ObjectImportInput) {
  requireAction(input, ['show'], 'object_import_read');
  return execute(input);
}
