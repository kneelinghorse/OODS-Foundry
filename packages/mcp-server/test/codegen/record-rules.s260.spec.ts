import { expect, it } from 'vitest';
import { validationReceiptIntegrityIssues } from '../../src/codegen/validation-profile.js';
import { getAjv } from '../../src/lib/ajv.js';
import codeOutput from '../../src/schemas/code.generate.output.json';
import pipelineOutput from '../../src/schemas/pipeline.output.json';
import type { UiSchema } from '../../src/schemas/generated.js';
import { handle as generate } from '../../src/tools/code.generate.js';
import { handle as compose } from '../../src/tools/design.compose.js';
import { handle as pipeline } from '../../src/tools/pipeline.js';

const generateHtml = (schema: UiSchema) => generate({ schema, framework: 'html', profile: 'build' });
async function composed(object: string, context: string) {
  const result = await compose({ object, context, options: { transient: true } } as never);
  expect(result.status, JSON.stringify(result.errors)).toBe('ok');
  return result.schema;
}

it('validates the disclosure for objects, workflows, screen matching and unnamed descriptions', async () => {
  const approval = await composed('Approval', 'form');
  const oldApproval = structuredClone(approval);
  delete oldApproval.object;
  const subscription = await composed('Subscription', 'detail');
  const workflow = await composed('Subscription', 'workflow');
  const unknown = structuredClone(workflow);
  unknown.workflow!.object = 'UnregisteredTeamObject';
  const dashboard = await compose({ intent: 'dashboard of trial activity', layout: 'dashboard', options: { transient: true } });
  const finding = await composed('Finding', 'detail');
  const cases = [
    { schema: approval, expected: { object: 'Approval', matchedBy: 'object', rules: ['approval-facts', 'form-facts'] } },
    { schema: oldApproval, expected: { object: 'Approval', matchedBy: 'screen', rules: ['approval-facts', 'form-facts'],
      note: "Found Approval through its screen id and label: an answer shows the approval's facts beside it (OODS-V221); no control edits a fact its form only shows (OODS-V223)." } },
    { schema: subscription, expected: { object: 'Subscription', matchedBy: 'object', rules: [],
      note: 'Found Subscription through object; it has no record rules.' } },
    { schema: workflow, expected: { object: 'Subscription', matchedBy: 'workflow', rules: [] } },
    { schema: unknown, expected: { object: null, rules: [],
      note: 'No record rules: workflow.object names "UnregisteredTeamObject", which is not registered.' } },
    { schema: dashboard.schema, expected: { object: null, rules: [] } },
    { schema: finding, expected: { object: 'Finding', matchedBy: 'object', rules: ['result-state'] } },
  ];
  const validateCode = getAjv().compile(codeOutput);
  const validatePipelineReceipt = getAjv().compile({ $defs: pipelineOutput.$defs, $ref: '#/$defs/validationReceipt' });
  for (const { schema, expected } of cases) {
    const reply = await generateHtml(schema);
    expect(reply.validationReceipt.recordRules).toMatchObject(expected);
    if (expected.object === null) expect(reply.validationReceipt.recordRules).not.toHaveProperty('matchedBy');
    expect(validateCode(reply), JSON.stringify(validateCode.errors)).toBe(true);
    expect(validatePipelineReceipt(reply.validationReceipt), JSON.stringify(validatePipelineReceipt.errors)).toBe(true);
    const old = structuredClone(reply);
    delete old.validationReceipt.recordRules;
    expect(validateCode(old), JSON.stringify(validateCode.errors)).toBe(true);
    expect(validatePipelineReceipt(old.validationReceipt), JSON.stringify(validatePipelineReceipt.errors)).toBe(true);
  }
}, 30_000);

it('discloses the selected rules on a refusal after matching an object', async () => {
  const schema = await composed('Approval', 'form');
  schema.screens[0]!.children!.push({ id: 'edit-shown', component: 'Input', props: { field: 'shown' } });
  const reply = await generateHtml(schema);
  expect(reply.status).toBe('error');
  expect(reply.errors?.[0]?.code).toBe('OODS-V223');
  expect(reply.validationReceipt.recordRules).toMatchObject({
    object: 'Approval', matchedBy: 'object', rules: ['approval-facts', 'form-facts'],
  });
  schema.object = 'UnregisteredTeamObject';
  const discoveryFailure = await generateHtml(schema);
  expect(discoveryFailure.errors?.[0]?.code).toBe('OODS-V224');
  expect(discoveryFailure.validationReceipt).not.toHaveProperty('recordRules');
});

it('carries Memory’s disclosure through pipeline_run without changing receipt integrity', async () => {
  const response = await pipeline({ object: 'Memory', context: 'detail', framework: 'html', options: { payloadMode: 'inline' } });
  expect(response.error).toBeUndefined();
  expect(response.code?.artifact?.contentHash).toBeTruthy();
  const direct = await generateHtml(await composed('Memory', 'detail'));
  expect(response.validationReceipt?.recordRules).toEqual(direct.validationReceipt.recordRules);
  expect(response.validationReceipt?.recordRules?.rules).toEqual(['memory-words']);
  const validate = getAjv().compile(pipelineOutput);
  expect(validate(response), JSON.stringify(validate.errors)).toBe(true);
  expect(validationReceiptIntegrityIssues(response.validationReceipt, {
    profile: 'build', defaulted: true, target: { requested: 'html', resolved: 'html', source: 'explicit' },
    artifactContentHash: response.code?.artifact?.contentHash,
  })).toEqual([]);
});
