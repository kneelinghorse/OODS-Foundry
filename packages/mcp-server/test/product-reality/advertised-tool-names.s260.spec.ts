import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { expect, it } from 'vitest';
import { getDefinition } from '../../src/errors/registry.js';
import { checkBrand } from '../../src/lib/brand-template.js';
import { renderDocument } from '../../src/render/document.js';
import { handle as generate } from '../../src/tools/code.generate.js';
import { handle as removeMapping } from '../../src/tools/map.delete.js';
import { handle as updateMapping } from '../../src/tools/map.update.js';
import { handle as validateObject } from '../../src/tools/object.validate.js';
import { handle as validateSchema } from '../../src/tools/repl.validate.js';
import { bareToolName, internalToolName } from './tool-language.js';

// s261 (next step 1932): the scan reads the server, the preview page the bridge serves and the published component
// contracts, and every string in their JSON but a maintainer's $comment (design_compose's advertised input is there).
const roots = ['../../src/', '../../../mcp-bridge/src/', '../../../component-contracts/src/'].map(root => fileURLToPath(new URL(root, import.meta.url)));
const packages = fileURLToPath(new URL('../../../', import.meta.url));

function internalToolSentences(): string[] {
  const hits: string[] = [];
  for (const base of roots) for (const file of fs.readdirSync(base, { recursive: true })) {
    if (typeof file !== 'string') continue;
    const where = path.relative(packages, path.join(base, file));
    const check = (text: string) => {
      const words = text.replace(/\s+/g, ' ').trim();
      if (words.includes(' ') && (internalToolName.test(words) || bareToolName.test(words))) hits.push(`${where} · ${words}`);
    };
    if (file.endsWith('.json') && !/(?:^|\/)(?:__tests__|__fixtures__|__snapshots__|fixtures)(?:\/|$)/.test(file)) {
      const visit = (value: unknown, key: string): void => {
        if (typeof value === 'string') { if (key !== '$comment') check(value); }
        else if (value && typeof value === 'object') for (const [name, entry] of Object.entries(value)) visit(entry, Array.isArray(value) ? key : name);
      };
      visit(JSON.parse(fs.readFileSync(path.join(base, file), 'utf8')), '');
      continue;
    }
    if (!file.endsWith('.ts') || /(?:^|\/)(?:__tests__|__fixtures__|__snapshots__)(?:\/|$)|(?:\.(?:spec|test)|\/generated)\.ts$/.test(file)) continue;
    const source = ts.createSourceFile(file, fs.readFileSync(path.join(base, file), 'utf8'), ts.ScriptTarget.Latest, true);
    const visit = (node: ts.Node): void => {
      if (ts.isStringLiteralLike(node) || ts.isTemplateExpression(node)) check(node.getText(source).slice(1, -1));
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return hits.sort();
}

it('keeps new tool instructions free of legacy internal names', () => {
  expect(internalToolSentences()).toEqual([]);
  expect('Run design.compose again.').toMatch(internalToolName);
  expect('map.apply requires exactly one of report or reportPath.').toMatch(internalToolName);
  expect('Run design_compose again. Use color.brand.A and tokens.css.').not.toMatch(internalToolName);
  expect("Auto-validate the generated schema via the `repl` tool's `validate` action.").toMatch(bareToolName);
  expect('Call schema (action=save) to persist the schema.').toMatch(bareToolName);
  expect('object_registry (action: list) describes each object; schema_store (action: save) keeps it.').not.toMatch(bareToolName);
});

it('gives callers usable recovery names for schema validation, codegen, mappings and compact HTML', async () => {
  const patch = await validateSchema({ mode: 'patch', schemaRef: 'compose-0123abcd' } as never);
  const code = await generate({ framework: 'react', schema: {
    version: '2026.03', screens: [{ id: 'unknown', component: 'NotAnOodsComponent' }],
  } });
  const update = await updateMapping({ id: 's260-nonexistent', updates: {} });
  const remove = await removeMapping({ id: 's260-nonexistent' });
  const html = renderDocument({ screenHtml: '<main>Compact page</main>', compact: true });
  const cases = [
    [JSON.stringify(patch.errors), 'Run design_compose again'],
    [JSON.stringify(code.errors), 'run schema_render (action: validate)'],
    [update.message, 'Use component_map_read (action: list)'],
    [remove.message, 'Use component_map_read (action: list)'],
    [html.match(/<!-- tokens\.css omitted[^]*?-->/)?.[0], 'use tokens_build to obtain'],
  ];
  for (const [words, tool] of cases) {
    expect(words).toContain(tool);
    expect(words).not.toMatch(internalToolName);
  }
});

it('uses advertised names for a component suggestion, an existing brand and the error registry fixes', async () => {
  const trait = await validateObject({ yaml: [
    'trait: { name: SampleTrait, version: 1.0.0, category: core, description: A test trait. }',
    'schema: {}',
    'view_extensions:',
    '  detail:',
    '    - { component: UnknownComponent, position: main, priority: 1 }',
  ].join('\n') });
  const component = trait.errors.find(error => error.kind === 'unknown-component')?.message;
  expect(component).toContain('catalog_list');
  expect(component).toContain('Use component_map');
  expect(component).not.toMatch(internalToolName);
  const issue = checkBrand({ brandId: 'A', documents: {} }).report.issues.find(issue => issue.rule === 'brand-id-taken');
  expect(issue?.message).toContain('change one with brand_apply');
  expect(issue?.message).not.toMatch(internalToolName);
  for (const [code, tool] of [['OODS-V005', 'code_generate'], ['OODS-V006', 'catalog_list'], ['OODS-V111', 'brand_apply']]) {
    const fix = getDefinition(code!)?.fix;
    expect(fix).toContain(tool);
    expect(fix).not.toMatch(internalToolName);
  }
});
