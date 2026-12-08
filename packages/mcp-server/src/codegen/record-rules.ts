import { approvalFactFields, approvalStatusField } from '../compose/approval-facts.js';
import { formFactFields } from '../compose/form-detail.js';
import { rememberedWordsGate } from '../compose/remembered-facts.js';
import { resultStateFields } from '../compose/result-state.js';
import type { ComposedObject } from '../objects/trait-composer.js';
import type { UiSchema } from '../schemas/generated.js';
import type { CodegenRecordRules } from './types.js';

export function recordRulesOf(schema: UiSchema, object: string | null, composed?: ComposedObject): CodegenRecordRules {
  if (object === null) {
    return {
      object, rules: [],
      note: schema.workflow?.object
        ? `No record rules: workflow.object names "${schema.workflow.object}", which is not registered.`
        : 'No record rules: no registered object was found through object, workflow.object or a screen id and label.',
    };
  }

  const matchedBy = schema.workflow?.object ? 'workflow' : typeof schema.object === 'string' ? 'object' : 'screen';
  const operand = { object: 'object', workflow: 'workflow.object', screen: 'its screen id and label' }[matchedBy];
  const found = `Found ${object} through ${operand}`;
  if (!composed) return { object, matchedBy, rules: [], note: `${found}, but its definition could not be loaded. No record rules were applied.` };

  const rules: CodegenRecordRules['rules'] = [];
  const descriptions: string[] = [];
  if (approvalStatusField(composed) && approvalFactFields(composed).size) {
    rules.push('approval-facts');
    descriptions.push("an answer shows the approval's facts beside it (OODS-V221)");
  }
  if (resultStateFields(schema, composed).size) {
    rules.push('result-state');
    descriptions.push('a result state uses a neutral badge or plain text (OODS-V211)');
  }
  if (formFactFields(composed).size) {
    rules.push('form-facts');
    descriptions.push('no control edits a fact its form only shows (OODS-V223)');
  }
  const gate = rememberedWordsGate(composed);
  const words = gate?.bound('words');
  if (gate && words) {
    const conditions = gate.removedStates.length ? [`its ${gate.lifecycleField ?? 'status'} is ${gate.removedStates.join(' or ')}`] : [];
    if (gate.removedAt) conditions.push(`${gate.removedAt} is set`);
    rules.push('memory-words');
    descriptions.push(`a memory's words (${words}) are hidden when ${conditions.join(' or ')}`);
  }
  const note = descriptions.length ? `${found}: ${descriptions.join('; ')}.` : `${found}; it has no record rules.`;
  return { object, matchedBy, rules, note };
}
