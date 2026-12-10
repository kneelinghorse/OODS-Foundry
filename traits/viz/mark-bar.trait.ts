import type { TraitDefinition } from '../../src/core/trait-definition.ts';

const MarkBarTrait = {
  trait: {
    name: 'MarkBar',
    version: '0.2.2',
    description:
      'Canonical rectangular mark for magnitude comparisons with stacked/grouped support.',
    category: 'viz.mark',
    tags: ['viz', 'mark', 'bar', 'comparison'],
  },

  parameters: [
    {"name": "chart", "type": "object", "required": false, "description": "Read-only chart rendered by public viz_render during code generation. Payment events retain the Subscription projection. Record-array charts bind a declared object array and use authored sampleRows to seed generated sample records, with no separate generated chart series. Edge-array charts bind a declared neighborhood array: sorted distinct node ids, row-ordered directed links, optional bidirectional reverse links deduplicated by ordered pair, without numeric values or groups. Static SVG assets are keyed by seed record identity; consumers can replace the typed svg prop. One distinct chart declaration is supported per generated object; repeated identical projections share the same asset."},
    {"name": "title", "type": "string", "required": false, "description": "Title for the bound chart and its accessible figure."},
    {"name": "description", "type": "string", "required": false, "description": "Description of the bound chart measurements and units."},
    {"name": "renderIntent", "type": "string", "required": false, "default": "{}", "description": "JSON-encoded Cartesian viz_render input fragment for the governed authoring recipes. Data rows remain a consumer operand."},
    {"name": "previewSvg", "type": "string", "required": false, "description": "Static SVG returned by viz_render for the authored sample; omitted until a chart is rendered."},

    {
      name: 'orientation',
      type: 'string',
      required: true,
      description: 'Axis orientation used for laying out bar rectangles.',
      default: 'vertical',
      validation: {
        enum: ['vertical', 'horizontal'],
      },
    },
    {
      name: 'bandPadding',
      type: 'number',
      required: false,
      description: 'Fractional padding between category bands (0-0.5).',
      default: 0.1,
      validation: {
        minimum: 0,
        maximum: 0.5,
      },
    },
    {
      name: 'cornerRadius',
      type: 'number',
      required: false,
      description: 'Pixel radius applied to bar corners.',
      default: 2,
      validation: {
        minimum: 0,
        maximum: 12,
      },
    },
    {
      name: 'stacking',
      type: 'string',
      required: false,
      description: 'Aggregation strategy when multiple series share the mark.',
      default: 'auto',
      validation: {
        enum: ['auto', 'normalize', 'none'],
      },
    },
  ] as const,

  schema: {
    viz_mark_type: {
      type: 'string',
      required: true,
      description: 'Normalized mark identifier consumed by renderer adapters.',
      default: 'bar',
      validation: {
        enum: ['bar'],
      },
    },
    viz_mark_orientation: {
      type: 'string',
      required: true,
      description: 'Orientation flag for aligning axes and fallbacks.',
      default: 'vertical',
      validation: {
        enum: ['vertical', 'horizontal'],
      },
    },
    viz_mark_band_padding: {
      type: 'number',
      required: false,
      description: 'Fractional padding between bars within a category.',
      default: 0.1,
      validation: {
        minimum: 0,
        maximum: 0.5,
      },
    },
    viz_mark_corner_radius: {
      type: 'number',
      required: false,
      description: 'Corner radius applied to rendered bars.',
      default: 2,
      validation: {
        minimum: 0,
        maximum: 12,
      },
    },
    viz_mark_stacking: {
      type: 'string',
      required: false,
      description: 'Stacking semantics applied to grouped series.',
      default: 'auto',
      validation: {
        enum: ['auto', 'normalize', 'none'],
      },
    },
    viz_mark_role: {
      type: 'string',
      required: true,
      description: 'Semantic role used by heuristics, docs, and filtering.',
      default: 'comparison',
    },
    viz_mark_a11y_label: {
      type: 'string',
      required: true,
      description: 'Accessible description fragment for assistive tech fallbacks.',
      default: 'Bar mark showing magnitude per category.',
    },
  },

  semantics: {
    viz_mark_type: {
      semantic_type: 'viz.mark.type',
      token_mapping: 'tokenMap(viz.mark.type)',
      ui_hints: {
        component: 'VizMarkSummary',
      },
    },
    viz_mark_orientation: {
      semantic_type: 'viz.mark.orientation',
      token_mapping: 'tokenMap(viz.mark.orientation)',
      ui_hints: {
        component: 'VizOrientationBadge',
      },
    },
    viz_mark_band_padding: {
      semantic_type: 'viz.mark.spacing',
      token_mapping: 'tokenMap(viz.mark.spacing)',
      ui_hints: {
        component: 'NumericPreview',
        unit: 'fraction',
      },
    },
    viz_mark_corner_radius: {
      semantic_type: 'viz.mark.corner_radius',
      token_mapping: 'tokenMap(viz.mark.corner_radius)',
      ui_hints: {
        component: 'NumericPreview',
        unit: 'px',
      },
    },
    viz_mark_stacking: {
      semantic_type: 'viz.mark.stacking',
      token_mapping: 'tokenMap(viz.mark.stacking)',
      ui_hints: {
        component: 'VizStackingHint',
      },
    },
    viz_mark_a11y_label: {
      semantic_type: 'a11y.description',
      token_mapping: 'tokenMap(a11y.chart.description)',
      ui_hints: {
        component: 'ScreenReaderHint',
      },
    },
  },

  view_extensions: {
    detail: [
      {
        component: 'VizMarkPreview',
        position: 'top',
        priority: 60,
        props: {
          svgParameter: 'previewSvg',
          typeField: 'viz_mark_type',
          orientationField: 'viz_mark_orientation',
          stackingField: 'viz_mark_stacking',
        },
      },
    ],
    dashboard: [
      {
        component: 'VizMarkPreview',
        position: 'top',
        priority: 60,
        props: {
          svgParameter: 'previewSvg',
          typeField: 'viz_mark_type',
          orientationField: 'viz_mark_orientation',
          stackingField: 'viz_mark_stacking',
        },
      },
    ],
    form: [
      {
        component: 'VizMarkControls',
        position: 'top',
        props: {
          intentParameter: 'renderIntent',
          orientationField: 'viz_mark_orientation',
          paddingField: 'viz_mark_band_padding',
          stackingField: 'viz_mark_stacking',
          cornerRadiusField: 'viz_mark_corner_radius',
        },
      },
    ],
    list: [
      {
        component: 'VizRoleBadge',
        props: {
          intentParameter: 'renderIntent',
          labelField: 'viz_mark_role',
        },
      },
    ],
  },

  tokens: {
    'viz.mark.bar.fill.default': 'var(--cmp-viz-mark-bar-fill)',
    'viz.mark.bar.stroke.default': 'var(--cmp-viz-mark-bar-stroke)',
    'viz.mark.bar.spacing': 'var(--cmp-viz-mark-spacing)',
  },

  dependencies: ['EncodingPositionX', 'EncodingPositionY'] as const,

  metadata: {
    created: '2025-11-15',
    owners: ['Viz team', 'Design team'],
    maturity: 'alpha',
    conflicts_with: ['MarkLine', 'MarkPoint', 'MarkArea'],
    accessibility: {
      rule_reference: 'A11Y-R-04',
      notes: 'Requires redundant text/table fallback in paired specs.',
    },
    regionsUsed: ['detail', 'dashboard', 'form', 'list'],
    examples: ['RevenueByRegion', 'TicketVolumeByQueue'],
    references: [
      'RDS.7 Trait-Driven Visualization System Specification (v0.1)',
    ],
  },
} as const satisfies TraitDefinition;

export default MarkBarTrait;
