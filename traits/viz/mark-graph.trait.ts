import type { TraitDefinition } from '../../src/core/trait-definition.ts';

const MarkGraphTrait = {
  trait: {
    name: 'MarkGraph', version: '0.1.2',
    description: 'Read-only force graph over a declared neighborhood edge array, rendered by public viz_render.',
    category: 'viz.mark', tags: ['viz', 'mark', 'graph', 'relationship'],
  },
  parameters: [
    { name: 'chart', type: 'object', required: false, description: "Read-only chart rendered by public viz_render during code generation. Payment events retain the Subscription projection. Record-array charts bind a declared object array and use authored sampleRows to seed generated sample records, with no separate generated chart series. Edge-array charts bind a declared neighborhood array: sorted distinct node ids, row-ordered directed links, optional bidirectional reverse links deduplicated by ordered pair, without numeric values or groups. Static SVG assets are keyed by seed record identity; consumers can replace the typed svg prop. One distinct chart declaration is supported per generated object; repeated identical projections share the same asset." },
    { name: 'title', type: 'string', required: false, description: 'Title for the chart and its accessible figure.' },
    { name: 'description', type: 'string', required: false, description: 'Accessible description including the provenance of example edges.' },
    { name: 'previewSvg', type: 'string', required: false, description: 'Static SVG returned by public viz_render.' },
  ],
  schema: {
    viz_mark_type: { type: 'string', required: true, default: 'graph', description: 'Normalized graph mark identifier.', validation: { enum: ['graph'] } },
  },
  view_extensions: {
    detail: [{ component: 'VizGraphPreview', position: 'top', priority: 60, props: { svgParameter: 'previewSvg' } }],
  },
  metadata: {
    created: '2026-09-14', updated: '2026-09-14', owners: ['Viz team'], maturity: 'alpha', regionsUsed: ['detail'],
    accessibility: { notes: 'The wrapper names the static graph; node identifiers and the description remain available without color or interaction.' },
  },
} as const satisfies TraitDefinition;

export default MarkGraphTrait;
