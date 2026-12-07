import type { UiSchema } from '../schemas/generated.js';
import { compositionObject, screenTitle } from './screen-shell.js';
import { handle as compose } from '../tools/design.compose.js';
import { seedSchema } from '../compose/workflow-assembler.js';
import { schemaNodes, seedPreviewModel } from './preview-model.js';
import { shownSampleRecord, workflowSampleRecords } from './workflow-data-emitter.js';
import { archiveFieldOf } from '../objects/field-bindings.js';

/** Public compositions, HTML and standalone apps use the preview's same deterministic record. */
export async function renderSeed(schema: UiSchema) {
  const screen = schema.screens[0];
  const label = screen?.meta?.label;
  const template = schema.workflow ? 'workflow' : screen?.id.match(/^screen-([a-z]+)-/)?.[1] ?? 'detail';
  const object = compositionObject(schema);
  // Inline compositions share the list template but have no rows collection.
  const context = template === 'list' && !schemaNodes(schema).some(node => node.collection?.source === 'rows') ? 'inline' : template;
  let workflowSchema = schema.workflow ? schema : object ? await seedSchema({ object }, compose) : undefined;
  if (workflowSchema && workflowSchema !== schema) workflowSchema = { ...workflowSchema, objectSchema: { ...workflowSchema.objectSchema, ...schema.objectSchema }, seed: schema.seed };
  const records = workflowSampleRecords(workflowSchema ?? schema);
  // s259-m02: a live record, by the archive flag the team bound (archiveFieldOf).
  const record = shownSampleRecord(records, archiveFieldOf((workflowSchema ?? schema).objectSchema)) ?? {};
  const model = seedPreviewModel({ schema, context, object, workflowSchema });
  // s259-m01 (settled 1.9): a screen its author retitled keeps the author's title as its page title.
  const authored = typeof label === 'string' && object && label !== screenTitle(object, context) ? label : undefined;
  return { record, records, model, title: object ? authored ?? `${object} ${context}` : label };
}
