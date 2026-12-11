import type { TraitDefinition } from '../../src/core/trait-definition.ts';

const MarkAreaTrait = {
  trait: {
    name: 'MarkArea',
    version: '0.2.3',
    description: 'Canonical area mark for cumulative totals and ranges.',
    category: 'viz.mark',
    tags: ['viz', 'mark', 'area', 'band'],
  },

  parameters: [
    {
      "name": "chart",
      "type": "object",
      "required": false,
      "description": "A read-only chart that code generation draws with viz_render. With source payment-events, it draws each entry of the record's payment_history by its at and amount, whatever dateFields and amountField name, and its description calls them the subscription's payments. With source record-array, it draws the rows of a declared object array (dataField), and generated sample records take those rows from sampleRows. Each seed record gets its own static SVG, which an app can replace through the typed svg prop. A generated object takes one distinct chart declaration; identical declarations share one SVG."
    },
    {
      "name": "title",
      "type": "string",
      "required": false,
      "description": "Title for the bound chart and its accessible figure.",
      "default": "Payment amounts"
    },
    {
      "name": "description",
      "type": "string",
      "required": false,
      "description": "Description of the bound chart measurements and units.",
      "default": "Values recorded for this record."
    },
    {
      "name": "previewSvg",
      "type": "string",
      "required": false,
      "description": "Static SVG returned by viz_render for the authored sample."
    },
    {
      "name": "renderIntent",
      "type": "string",
      "required": false,
      "default": "{}",
      "description": "JSON-encoded Cartesian viz_render input fragment for the governed authoring recipes. Data rows remain a consumer operand."
    },
    {
      "name": "curve",
      "type": "string",
      "required": false,
      "description": "Curve interpolation strategy applied between samples.",
      "default": "linear",
      "validation": {
        "enum": [
          "linear",
          "monotone",
          "step"
        ]
      }
    },
    {
      "name": "opacity",
      "type": "number",
      "required": false,
      "description": "Fill opacity used for the area band.",
      "default": 0.65,
      "validation": {
        "minimum": 0.2,
        "maximum": 1
      }
    },
    {
      "name": "baseline",
      "type": "string",
      "required": false,
      "description": "Baseline reference for filling the region (zero or min).",
      "default": "zero",
      "validation": {
        "enum": [
          "zero",
          "min"
        ]
      }
    },
    {
      "name": "tension",
      "type": "number",
      "required": false,
      "description": "Default for each record's viz_area_tension field, from 0 to 1. Charts OODS Foundry draws do not use it: tension shapes only cardinal and bundle curves, and this trait's curves are linear, monotone and step.",
      "default": 0.3,
      "validation": {
        "minimum": 0,
        "maximum": 1
      }
    }
  ],

  schema: {
    viz_mark_type: {
      type: 'string',
      required: true,
      description: 'Normalized mark identifier consumed by renderer adapters.',
      default: 'area',
      validation: {
        enum: ['area'],
      },
    },
    viz_area_curve: {
      type: 'string',
      required: false,
      description: 'Interpolation strategy applied between samples.',
      default: 'linear',
      validation: {
        enum: ['linear', 'monotone', 'step'],
      },
    },
    viz_area_opacity: {
      type: 'number',
      required: false,
      description: 'Fill opacity used for the area band.',
      default: 0.65,
      validation: {
        minimum: 0.2,
        maximum: 1,
      },
    },
    viz_area_baseline: {
      type: 'string',
      required: false,
      description: 'Baseline reference for filling the region.',
      default: 'zero',
      validation: {
        enum: ['zero', 'min'],
      },
    },
    viz_area_tension: {
      type: 'number',
      required: false,
      description: 'Recorded curve tension from 0 to 1. Tension applies to cardinal and bundle curves. This trait supports linear, monotone and step curves.',
      default: 0.3,
      validation: {
        minimum: 0,
        maximum: 1,
      },
    },
    viz_mark_role: {
      type: 'string',
      required: true,
      description: 'Semantic role for heuristics and docs.',
      default: 'band',
    },
    viz_mark_a11y_label: {
      type: 'string',
      required: true,
      description: 'Accessible description fragment for describing area marks.',
      default: 'Area mark representing cumulative or range-based values.',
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
    viz_area_curve: {
      semantic_type: 'viz.mark.curve',
      token_mapping: 'tokenMap(viz.mark.curve)',
      ui_hints: {
        component: 'VizCurveHint',
      },
    },
    viz_area_opacity: {
      semantic_type: 'viz.mark.opacity',
      token_mapping: 'tokenMap(viz.mark.opacity)',
      ui_hints: {
        component: 'NumericPreview',
        unit: 'opacity',
      },
    },
    viz_area_baseline: {
      semantic_type: 'viz.mark.baseline',
      token_mapping: 'tokenMap(viz.mark.baseline)',
      ui_hints: {
        component: 'TextBadge',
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
        component: 'VizAreaPreview',
        position: 'top',
        priority: 55,
        props: {
          curveField: 'viz_area_curve',
          opacityField: 'viz_area_opacity',
          svgParameter: 'previewSvg',
          baselineField: 'viz_area_baseline',
        },
      },
    ],
    form: [
      {
        component: 'VizAreaControls',
        position: 'top',
        props: {
          intentParameter: 'renderIntent',
          curveField: 'viz_area_curve',
          opacityField: 'viz_area_opacity',
          baselineField: 'viz_area_baseline',
          tensionField: 'viz_area_tension',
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
    'viz.mark.area.fill.default': 'var(--cmp-viz-mark-area-fill)',
    'viz.mark.area.opacity.default': 'var(--cmp-viz-mark-area-opacity)',
    'viz.mark.area.baseline.stroke': 'var(--cmp-viz-axis-base)',
  },

  dependencies: ['EncodingPositionX', 'EncodingPositionY'] as const,

  metadata: {
    created: '2025-11-15',
    owners: ['Viz team', 'Design team'],
    maturity: 'alpha',
    conflicts_with: ['MarkBar', 'MarkLine', 'MarkPoint'],
    accessibility: {
      rule_reference: 'A11Y-R-06',
      notes: 'Convey baseline reference in descriptive text output.',
    },
    regionsUsed: ['detail', 'form', 'list'],
    examples: ['ForecastRange', 'BurnDownVariance'],
    references: [
      'RDS.7 Trait-Driven Visualization System Specification (v0.1)',
    ],
  },
} as const satisfies TraitDefinition;

export default MarkAreaTrait;
