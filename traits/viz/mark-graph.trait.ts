import type { TraitDefinition } from '../../src/core/trait-definition.ts';

const MarkGraphTrait = {
  trait: {
    name: 'MarkGraph', version: '0.1.4',
    description: 'Read-only force graph over a declared neighborhood edge array, rendered by public viz_render.',
    category: 'viz.mark', tags: ['viz', 'mark', 'graph', 'relationship'],
  },
  parameters: [
    {
      "name": "chart",
      "type": "object",
      "required": false,
      "description": "A read-only chart that code generation draws with viz_render. With source edge-array, it draws a network from a declared array of links (dataField): distinct node IDs in sorted order and one directed link per ordered pair. It includes the reverse pair for bidirectional rows. Links carry no values or groups. Each seed record gets its own static SVG, which an app can replace through the typed svg prop. A generated object takes one distinct chart declaration; identical declarations share one SVG."
    },
    {
      "name": "title",
      "type": "string",
      "required": false,
      "description": "Title for the chart and its accessible figure."
    },
    {
      "name": "description",
      "type": "string",
      "required": false,
      "description": "Accessible description including the provenance of example edges."
    },
    {
      "name": "previewSvg",
      "type": "string",
      "required": false,
      "description": "Static SVG returned by public viz_render."
    }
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
