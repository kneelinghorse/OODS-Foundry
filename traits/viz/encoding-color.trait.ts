import type { TraitDefinition } from '../../src/core/trait-definition.ts';

const EncodingColorTrait = {
  trait: {
    name: 'EncodingColor',
    version: '0.2.2',
    description: 'Maps a data field to color using a governed palette and records a redundant encoding.',
    category: 'viz.encoding',
    tags: ['viz', 'encoding', 'color'],
  },

  parameters: [
    {
      "name": "renderIntent",
      "type": "string",
      "required": false,
      "default": "{}",
      "description": "JSON-encoded Cartesian viz_render input fragment for the governed authoring recipes. Data rows remain a consumer operand."
    },
    {
      "name": "supportedSchemes",
      "type": "string[]",
      "required": true,
      "description": "Palette categories that this encoding may leverage.",
      "default": [
        "categorical",
        "sequential",
        "diverging"
      ]
    },
    {
      "name": "defaultScheme",
      "type": "string",
      "required": true,
      "description": "Palette category used when author does not specify.",
      "default": "categorical",
      "validation": {
        "enum": [
          "categorical",
          "sequential",
          "diverging"
        ]
      }
    },
    {
      "name": "redundancyMechanism",
      "type": "string",
      "required": true,
      "description": "Non-color fallback used to satisfy equivalence rules.",
      "default": "texture",
      "validation": {
        "enum": [
          "texture",
          "shape",
          "label"
        ]
      }
    },
    {
      "name": "minContrast",
      "type": "number",
      "required": false,
      "description": "Target contrast ratio between adjacent categories, recorded in the encoding definition.",
      "default": 4.5,
      "validation": {
        "minimum": 3,
        "maximum": 7
      }
    },
    {
      "name": "channel",
      "type": "string",
      "required": false,
      "description": "Which graphical channel color touches (fill vs stroke).",
      "default": "fill",
      "validation": {
        "enum": [
          "fill",
          "stroke"
        ]
      }
    }
  ],

  schema: {
    viz_encoding_color_field: {
      type: 'string',
      required: true,
      description: 'Data field bound to chroma.',
    },
    viz_encoding_color_scheme: {
      type: 'string',
      required: true,
      description: 'Palette category used for this encoding.',
      default: 'categorical',
      validation: {
        enumFromParameter: 'supportedSchemes',
      },
    },
    viz_encoding_color_channel: {
      type: 'string',
      required: false,
      description: 'Graphical channel that carries color (fill or stroke).',
      default: 'fill',
      validation: {
        enum: ['fill', 'stroke'],
      },
    },
    viz_encoding_color_redundancy: {
      type: 'string',
      required: true,
      description: 'Secondary channel used for equivalence (texture, shape, label).',
      default: 'texture',
      validation: {
        enum: ['texture', 'shape', 'label'],
      },
    },
    viz_encoding_color_min_contrast: {
      type: 'number',
      required: false,
      description: 'Target contrast ratio between adjacent categories, recorded in the encoding definition.',
      default: 4.5,
      validation: {
        minimum: 3,
        maximum: 7,
      },
    },
    viz_encoding_color_description: {
      type: 'string',
      required: false,
      description: 'Natural language summary for fallback narratives.',
      default: 'Uses a governed palette with a redundant encoding.',
    },
  },

  semantics: {
    viz_encoding_color_field: {
      semantic_type: 'viz.encoding.field',
      token_mapping: 'tokenMap(viz.encoding.field)',
      ui_hints: {
        component: 'FieldReference',
      },
    },
    viz_encoding_color_scheme: {
      semantic_type: 'viz.encoding.palette',
      token_mapping: 'tokenMap(viz.palette.scheme)',
      ui_hints: {
        component: 'TextBadge',
      },
    },
    viz_encoding_color_channel: {
      semantic_type: 'viz.encoding.channel',
      token_mapping: 'tokenMap(viz.channel)',
      ui_hints: {
        component: 'TextBadge',
      },
    },
    viz_encoding_color_redundancy: {
      semantic_type: 'viz.encoding.redundancy',
      token_mapping: 'tokenMap(viz.redundancy)',
      ui_hints: {
        component: 'TextBadge',
      },
    },
    viz_encoding_color_min_contrast: {
      semantic_type: 'viz.encoding.contrast',
      token_mapping: 'tokenMap(viz.a11y.contrast)',
      ui_hints: {
        component: 'NumericPreview',
        unit: 'ratio',
      },
    },
  },

  view_extensions: {
    detail: [{ component: 'VizEncodingBadge', position: 'sidebar', props: { intentParameter: 'renderIntent', channel: 'color' } }],
    form: [
      { component: 'VizColorControls', position: 'top', props: { intentParameter: 'renderIntent', schemeField: 'viz_encoding_color_scheme', channelField: 'viz_encoding_color_channel', redundancyField: 'viz_encoding_color_redundancy', contrastField: 'viz_encoding_color_min_contrast' } },
      { component: 'VizColorLegendConfig', position: 'top', props: { intentParameter: 'renderIntent' } },
    ],
    list: [
      {
        component: 'VizEncodingBadge',
        props: {
          intentParameter: 'renderIntent',
          channel: 'color',
          axis: 'color',
          fieldField: 'viz_encoding_color_field',
        },
      },
    ],
  },

  tokens: {
    'viz.encoding.color.palette.categorical': 'var(--cmp-viz-color-categorical)',
    'viz.encoding.color.palette.sequential': 'var(--cmp-viz-color-sequential)',
    'viz.encoding.color.palette.diverging': 'var(--cmp-viz-color-diverging)',
  },

  dependencies: [{ trait: 'ScaleLinear', optional: true }] as const,

  metadata: {
    created: '2025-11-15',
    owners: ['Viz team', 'Accessibility team'],
    maturity: 'alpha',
    accessibility: {
      rule_reference: 'A11Y-R-01',
      notes: 'For a color field, A11Y-R-01 checks for shape or detail encoding, or a ready table with a column for the field.',
    },
    regionsUsed: ['detail', 'form', 'list'],
    references: [
      'OODS Foundry accessibility equivalence rule A11Y-R-01',
      'RDS.7 Trait-Driven Visualization System Specification (v0.1)',
    ],
  },
} as const satisfies TraitDefinition;

export default EncodingColorTrait;
