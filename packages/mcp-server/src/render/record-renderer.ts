import { archiveFieldOf, statusFieldOf } from '../objects/field-bindings.js';
import { addressCollectionSummary, formatDateTime, formatReadOnlyValue, formatRecordLabel, formatReferenceLabel, selectOptionsWithValue, statusOptionsInOrder } from '@oods/component-contracts';
import type { UiElement, UiSchema } from '../schemas/generated.js';
import type { CodegenOptions } from '../codegen/types.js';
import { holdsValue, isReferenceField, leftOutBySample, mayBeUnrecorded, OMIT_EMPTY_PROP, omitEmptyFields, OPENED_STATUSES_PROP, orderedStatusSelect, RECORD_STATE_PROPS, resolveFieldProps, resolveFrameworkChildContent, resolveFrameworkRecipeProps, snakeToCamel, STATUSES_PROP, valueSelect, WHEN_UNSET_PROP } from '../codegen/binding-utils.js';
import { recordDisplayValue } from '../compose/record-display.js';
import { pageRecord } from '../compose/remembered-facts.js';
import { fieldLabel } from '../compose/label-generator.js';
import { collectionSources } from '../codegen/collection-emitter.js';
import { withHtmlActions, htmlInteractions } from './html-interactions.js';
import { deriveConsumerModel, schemaNodes, seedPreviewModel } from '../codegen/preview-model.js';
import { collectUiStateBranches } from '../codegen/state-contract.js';
import { executeCompositionDirectives } from '../codegen/composition-directives.js';
import { normalizeSchemaForFramework } from '../codegen/framework-normalization.js';
import { runPreEmit } from '../codegen/pre-emit.js';
import { referenceInspection } from '../codegen/reference-inspection.js';
import { compositionObject, screenShell, screenTitle } from '../codegen/screen-shell.js';
import { escapeHtml } from './escape-html.js';
import { renderTree } from './tree-renderer.js';

/** Resolve declared fields as data, never by evaluating the framework's expression strings. */
// s222-m03 (#2502 ruling 16): the title field of the collection whose rows are being bound, so each row is named by its
// record's title. Binding is synchronous, so the collection sets it around its own rows only.
let rowLabelField: string | undefined;

export function bindRecordSchema(schema: UiSchema, model: Record<string, unknown>, objectName = compositionObject(schema)): UiSchema {
  const fields = schema.objectSchema ?? {};
  const statusField = statusFieldOf(fields);
  const raw = (field: unknown, row: Record<string, unknown>): unknown => typeof field === 'string' ? row[snakeToCamel(field)] ?? row[field] : undefined;
  const display = (field: string, row: Record<string, unknown>): unknown => {
    const entry = fields[field];
    const shown = recordDisplayValue(field, fields, name => raw(name, row));
    if (!entry?.titleReferences?.length && (entry?.referenceLabels || entry?.displayLabelField)) return formatReferenceLabel(raw(field, row), raw(entry.displayLabelField, row) ?? entry.referenceLabels?.[String(raw(field, row))], entry.displayLabel ?? fieldLabel(field));
    return isReferenceField(entry) || isReferenceField(fields[entry?.displayFallbackField ?? '']) ? formatRecordLabel(shown, entry?.semanticType === 'text.label') : typeof shown === 'number' ? String(shown) : shown;
  };
  const walk = (source: UiElement, row: Record<string, unknown>, suffix = ''): UiElement[] => {
    if (source.state && source.state !== (row.uiState ?? 'success') && !(source.state === 'success' && row.uiState === 'empty' && collectionSources([source]).has('rows'))) return [];
    // s247-m01: a place that opts in is not drawn where the record holds no value for it, as React and Vue leave it out.
    const shown = omitEmptyFields(source, fields);
    if (shown && !shown.some(field => holdsValue(raw(field, row)))) return [];
    // s249-m03: a declared action's button is drawn only for a record whose state it moves from (html-interactions.ts),
    // as React and Vue gate it.
    // s249-m03: so is a place drawn only for some states, or only where a field is unset (compose/ending-fields.ts); the
    // state a form opened with is the shown record's own here.
    for (const prop of [STATUSES_PROP, OPENED_STATUSES_PROP]) {
      const statuses = source.props?.[prop];
      if (typeof statuses === 'string' && !statuses.split(' ').includes(String(raw(statusField, row) ?? ''))) return [];
    }
    const unset = source.props?.[WHEN_UNSET_PROP];
    if (typeof unset === 'string' && holdsValue(raw(unset, row))) return [];
    const node = structuredClone(source);
    node.id += suffix;
    const authored = source.props ?? {};
    node.props = { ...resolveFieldProps(source, fields), ...authored };
    const props = node.props;
    delete props[OMIT_EMPTY_PROP];
    for (const prop of RECORD_STATE_PROPS) delete props[prop];
    if (source.children?.some(child => child.collectionControl === 'search')) props['data-oods-collection-toolbar'] = true;
    const recipe = resolveFrameworkRecipeProps(source, fields);
    for (const key of recipe.consumedProps) delete props[key];
    for (const binding of recipe.bindings) {
      const field = authored[binding.sourceProp];
      let value = binding.literal ? authored[binding.sourceProp] : raw(field, row);
      if (binding.sourceProp === 'minorUnitsParameter' && binding.targetProp === 'minorUnits') value = fields[String(authored.amountField)]?.money?.minorUnits;
      if (node.component === 'RelativeTimestamp' && binding.targetProp === 'caption') {
        const fallback = String(authored.fallbackField);
        value = raw(authored.field, row) == null && raw(fallback, row) != null ? fields[fallback]?.displayLabel ?? fieldLabel(fallback) : authored.caption;
      }
      if (binding.sourceProp === 'statesParameter') value = row.allowedTransitions;
      if (node.component === 'PreferenceEditor' && binding.sourceProp === 'documentField') value = JSON.stringify(value ?? {}, null, 2);
      if (typeof field === 'string' && (['titleField', 'labelField'].includes(binding.sourceProp) || binding.targetProp === 'content' && node.component === 'StatusBadge')) value = display(field, row);
      if (typeof field === 'string' && binding.sourceProp === 'ownerIdField' && ['label', 'ownerLabel'].includes(binding.targetProp)) value = formatReferenceLabel(value, raw(fields[field]?.displayLabelField, row) ?? fields[field]?.referenceLabels?.[String(raw(field, row))], fieldLabel(field.replace(/_ids?$/, '')));
      // s223-m02 (#2527 ruling 13i): the address panel prints the record's addresses as React and Vue do.
      if (node.component === 'AddressCollectionPanel' && binding.targetProp === 'summary') value = addressCollectionSummary(value);
      // s266-m01: a currency a sample leaves out is passed as none, so a page never supplies the component's dollars.
      if (binding.targetProp === 'currency' && value == null && typeof field === 'string' && fields[field] && leftOutBySample(fields[field]!)) value = '';
      props[binding.targetProp] = value;
    }
    const field = authored.field;
    if (typeof field === 'string' && fields[field] && !source.collectionControl) {
      const content = resolveFrameworkChildContent(source, fields);
      if (content) {
        let value = raw(field, row);
        if (node.component === 'RelativeTimestamp') value ??= raw(authored.fallbackField, row);
        if (content.isChildren || ['label', 'title'].includes(content.propName ?? '')) value = display(field, row);
        if (source.meta?.intent === 'read-only-field') {
          const entry = fields[field]!;
          const stored = raw(field, row);
          if (isReferenceField(entry)) {
            value = formatReferenceLabel(stored, raw(entry.displayLabelField, row) ?? entry.referenceLabels?.[String(stored)], fieldLabel(field.replace(/_ids?$/, '')));
          } else if (entry.enum?.length) {
            const usesDefault = mayBeUnrecorded(entry) && !Object.hasOwn(entry.valueLabels ?? {}, '');
            value = usesDefault && (stored == null || stored === '') ? 'Not recorded' : display(field, row);
          } else {
            value = formatReadOnlyValue(stored, entry.type, false, entry.format, entry.valueLabels);
          }
        } else if (content.isChildren) {
          if (/date|time/.test(fields[field]!.type) && value) value = formatDateTime(String(value), { dateOnly: fields[field]!.type.replace(/\?$/, '') === 'date' });
          else if (typeof value === 'boolean') value = value ? 'Yes' : 'No';
          else if (Array.isArray(value)) value = value.join(', ');
        }
        if (!node.children?.length || !content.isChildren) props[content.isChildren ? (['CardHeader', 'DetailHeader'].includes(node.component) ? 'title' : 'text') : content.propName!] = value ?? (content.propName === 'checked' ? false : '');
      }
      if (node.component === 'StatusTimeline') props.status = raw(field, row);
    }
    // s248-m01 (next step 1861): a reference select names the record's own value when it does not list it, as React and Vue do.
    const valueOptions = valueSelect(source, fields);
    if (valueOptions) props.options = selectOptionsWithValue(valueOptions.options, raw(valueOptions.field, row), valueOptions.keptName ? raw(valueOptions.keptName, row) : undefined, valueOptions.subject);
    // s249-m03: a status select of an object that declares its order offers the record's state and its moves, as React and Vue do.
    const orderedOptions = orderedStatusSelect(source, fields, objectName, props.options);
    if (orderedOptions) props.options = statusOptionsInOrder(orderedOptions.options, raw(orderedOptions.field, row), orderedOptions.order);
    // s223-m02 (#2527 rulings 12 and 13a): a Switch carries its field's form value too, in the hidden input its script
    // keeps; a SegmentedControl's radios and a Combobox's hidden input take the field's name as Select does.
    if (typeof field === 'string' && ['Input', 'Checkbox', 'Switch', 'Select', 'SegmentedControl', 'Combobox', 'Textarea', 'DatePicker'].includes(node.component) && !source.collectionControl) props.name ??= field;
    delete props.field;
    delete props.fallbackField;
    if (node.component === 'StatusTimeline' && !source.children?.length && !['events', 'history', 'entries', 'stateHistory'].some(key => Array.isArray(props[key]) && (props[key] as unknown[]).length)) return [];
    // s266-m02: a badge with no status is named by the status table ("Unknown"), as in React and Vue and on the other pages.
    if (node.component === 'StatusBadge' && props.status !== undefined) props.label = props.content ?? (props.status === null || props.status === '' ? undefined : formatReadOnlyValue(props.status, 'string', true));
    if (source.collectionControl) props['data-oods-control'] = source.collectionControl;
    if (source.collectionControl === 'open') {
      props.className = [props.className, 'oods-collection-row'].filter(Boolean).join(' '); props['data-oods-action'] = 'handleRowClick';
      // s222-m03 (#2502 ruling 16): the row is named by the record's title, as in React and Vue.
      const name = rowLabelField ? display(rowLabelField, row) : undefined;
      props['aria-label'] = name ? String(name) : String(raw(authored.field, row) ?? '');
    }
    if (source.collectionControl === 'sort') props['data-oods-sort-field'] = authored.field;
    if (source.collectionControl === 'filter') props['data-oods-filter-field'] = authored.field;
    if (source.collectionControl === 'sort') props.value = 'asc';
    if (source.collectionControl === 'page' && row.collectionQuery && typeof row.collectionQuery === 'object') {
      const query = row.collectionQuery as Record<string, unknown>;
      Object.assign(props, { page: query.page, pageSize: query.pageSize, totalItems: query.total });
    }
    // s249-m02: a record's related lists draw the resolved lists its screen is given (row.related), as React and Vue do;
    // with none, nothing is drawn (component-map.ts renderRelatedArea writes the markup).
    if (source.collection?.source === 'related') {
      const lists = Array.isArray(row.related) ? row.related as Array<Record<string, unknown>> : [];
      if (!lists.some(list => list.applies !== false)) return [];
      node.props = { 'data-oods-related': lists };
      node.children = [];
      delete node.collection;
      return [node];
    }
    if (source.collection) {
      const values = row[source.collection.source];
      const records = Array.isArray(values) ? values : [];
      props['data-oods-collection'] = source.collection.source;
      const template = (source.children ?? []).filter(child => child.collectionControl !== 'empty');
      // s266-m01 (next step 1968): the list's search, filter and sort read each row's data in the page source, so a record's
      // row holds the record without what none of its pages shows. It held all of it.
      const held = (record: unknown) => source.collection!.source === 'rows' && record && typeof record === 'object' ? pageRecord(record as Record<string, unknown>, fields) : record;
      const outerLabelField = rowLabelField;
      rowLabelField = source.collection.source === 'rows' ? source.collection.labelField : undefined;
      // s222-m03 (#2502 ruling 13): the records are the list React and Vue write (an ordered list of items), so the list's
      // container, dividers and timeline rail are the same in every renderer.
      node.children = [{ id: `${node.id}-list`, component: 'Stack', props: { 'data-oods-collection-list': source.collection.source, ...(records.length ? {} : { hidden: true }) }, children: records.map((record, index): UiElement => ({ id: `${node.id}-row-${index + 1}`, component: 'Stack', props: { 'data-oods-row': JSON.stringify(held(record)) }, children: template.flatMap(child => walk(child, { ...row, ...record, collectionEvent: record }, `${suffix}-row-${index + 1}`)) })) }];
      rowLabelField = outerLabelField;
      node.children.push({ id: `${node.id}-empty-container`, component: 'Stack', props: { 'data-oods-empty': true, ...(records.length ? { hidden: true } : {}) }, children: (source.children ?? []).filter(child => child.collectionControl === 'empty').flatMap(child => walk({ ...child, state: undefined }, row, suffix)) });
      delete node.collection;
    } else if (source.collectionControl === 'archive') {
      const items = Array.isArray(authored.items) ? authored.items as Array<{ id: string; label: string }> : [];
      node.children = items.map((item, index): UiElement => ({ id: `${node.id}-archive-${index}`, component: 'Stack', children: (source.children ?? []).flatMap(child => walk(child, { ...row, rows: item.id === 'archived' ? row.archivedRows ?? [] : row.rows ?? [] }, `${suffix}-archive-${index}`)) }));
    } else if (source.collectionControl === 'event' && row.collectionEvent && typeof row.collectionEvent === 'object') {
      const event = row.collectionEvent as Record<string, unknown>;
      const payment = source.children?.find(child => child.collectionControl === 'payment-event');
      node.children = event.kind === 'payment' && payment ? [{ ...payment, id: `${node.id}-payment`, props: { ...payment.props, event } }] : [
        { id: `${node.id}-title`, component: 'Text', props: { as: 'strong', text: event.title } },
        { id: `${node.id}-time`, component: 'RelativeTimestamp', props: { datetime: event.at } },
        // s244-m01 (#2829): who acted, for whom and who approved, when the history entry names them (as React and Vue print it).
        ...(typeof event.attribution === 'string' && event.attribution ? [{ id: `${node.id}-attribution`, component: 'Text', props: { as: 'p', text: event.attribution } }] : []),
        { id: `${node.id}-description`, component: 'Text', props: { text: event.description } },
      ];
    } else node.children = source.children?.flatMap(child => walk(child, row, suffix));
    return [node];
  };
  return { ...schema, screens: schema.screens.flatMap(screen => walk(screen, model)) as UiSchema['screens'] };
}

/** The one body pipeline used by code.generate and repl documents. */
export function renderRecordBody(schema: UiSchema, options: CodegenOptions): string {
  const expanded = executeCompositionDirectives(schema);
  const prepared = withHtmlActions(runPreEmit(expanded, { options }).schema, options.objectName ?? compositionObject(expanded));
  const formRules = schemaNodes(prepared).some(node => {
    if (node.component !== 'Input' && node.component !== 'Textarea') return false;
    const attrs = resolveFieldProps(node, prepared.objectSchema);
    return attrs?.minLength !== undefined || attrs?.maxLength !== undefined
      || attrs?.pattern !== undefined || attrs?.min !== undefined || attrs?.max !== undefined;
  });
  const hasStates = collectUiStateBranches(schema.screens).length > 0;
  const states = hasStates ? ['success', 'loading', 'error', 'empty'] : ['success'];
  const contexts = schema.workflow?.screens ?? [{ id: schema.screens[0]!.id, context: '', route: '' }];
  const views: string[] = [];
  // s259-m02: the Archived tab lists the records whose archive flag is set, under the name the team bound.
  const archivedField = archiveFieldOf(schema.objectSchema);
  for (const context of contexts) {
    const single = schema.workflow ? { ...prepared, screens: prepared.screens.filter(screen => screen.id === context.id) as UiSchema['screens'] } : prepared;
    if (schema.workflow) single.screens = single.screens.map(screen => ({ ...screen, meta: { ...screen.meta, label: screenTitle(schema.workflow!.object, context.context) } })) as UiSchema['screens'];
    const base = schema.workflow ? seedPreviewModel({ schema: single, context: context.context, object: schema.workflow.object, workflowSchema: schema }) : options.sampleModel ?? deriveConsumerModel(schema);
    for (const state of states) {
      const archivedRows = (options.sampleRecords ?? []).filter(record => record[archivedField]).map(record => Object.fromEntries(Object.entries(record).map(([key, value]) => [snakeToCamel(key), value])));
      const model = { ...base, archivedRows, uiState: state, ...(state === 'empty' ? { rows: [], events: [], archivedRows: [] } : {}) };
      const bound = bindRecordSchema(single, model, options.objectName ?? compositionObject(expanded));
      if (hasStates) {
        const suffix = (node: UiElement): void => { node.id += `-${state}`; node.children?.forEach(suffix); };
        bound.screens.forEach(suffix);
      }
      const normalized = normalizeSchemaForFramework(bound, 'html');
      const shell = screenShell(normalized, options);
      const content = `${shell?.heading ? `<h1>${escapeHtml(shell.heading)}</h1>` : ''}${renderTree(normalized)}${state === 'success' ? referenceInspection(single, 'html', model) : ''}`;
      views.push(hasStates ? `<section data-oods-view-screen="${escapeHtml(context.id)}" data-oods-view-state="${state}"${state === 'success' && context === contexts[0] ? '' : ' hidden'}>${content}</section>` : content);
    }
  }
  const select = (attribute: string, label: string, entries: Array<{ value: string; label: string }>) => `<label class="oods-field">${label}<select class="oods-field-control" ${attribute}>${entries.map(entry => `<option value="${escapeHtml(entry.value)}">${escapeHtml(entry.label)}</option>`).join('')}</select></label>`;
  const controls = `${schema.workflow ? select('data-oods-sample-screen', 'Sample screen', contexts.map(entry => ({ value: entry.id, label: fieldLabel(entry.context) }))) : ''}${hasStates ? select('data-oods-sample-state', 'Sample state', states.map(value => ({ value, label: fieldLabel(value) }))) : ''}`;
  return `<div data-oods-html-page><p class="sample-notice">Sample data · Connect actions to your application.</p>${controls ? `<div class="oods-action-bar">${controls}</div>` : ''}${views.join('')}<p role="status" data-oods-action-notice></p></div>${htmlInteractions(formRules)}`;
}
