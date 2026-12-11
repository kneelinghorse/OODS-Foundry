import type { TraitDefinition } from '../../src/core/trait-definition.ts';

const LabelledTrait = {
  trait: {
    name: 'Labelled',
    version: '2.0.2',
    description: 'Provides canonical label, description, and placeholder copy for authored objects.',
    category: 'content',
    tags: ['label', 'description', 'copy', 'metadata'],
  },

  parameters: [
    {
      "name": "maxLabelLength",
      "type": "number",
      "required": false,
      "description": "Maximum label length in generated text inputs.",
      "default": 80,
      "validation": {
        "minimum": 1,
        "maximum": 255
      }
    },
    {
      "name": "maxDescriptionLength",
      "type": "number",
      "required": false,
      "description": "Maximum description length in generated text controls.",
      "default": 160,
      "validation": {
        "minimum": 1,
        "maximum": 1000
      }
    },
    {
      "name": "requireDescription",
      "type": "boolean",
      "required": false,
      "description": "When true, generated forms require a description.\n",
      "default": false
    },
    {
      "name": "copyVariants",
      "type": "string[]",
      "required": false,
      "description": "Named copy variants available for context-sensitive rendering.\n\"primary\" is the default label. Additional variants (e.g., \"short\", \"formal\")\ncan be used for list truncation, exports, or formal documents.\nGenerated screens do not use this parameter and show no copy variant.\n",
      "default": [
        "primary"
      ]
    }
  ],

  schema: {
    label: {
      type: 'string',
      required: true,
      description: 'Human-readable display name rendered in primary surfaces.',
    },
    description: {
      type: 'string',
      required: false,
      description: 'Supporting description used in detail contexts.',
    },
    placeholder: {
      type: 'string',
      required: false,
      description: 'Hint copy surfaced in form fields when empty.',
    },
  },

  semantics: {
    label: {
      semantic_type: 'text.label',
      token_mapping: 'tokenMap(text.label.*)',
      ui_hints: {
        component: 'TextHeading',
        maxLength: 80,
      },
    },
    description: {
      semantic_type: 'text.description',
      token_mapping: 'tokenMap(text.body.*)',
      ui_hints: {
        component: 'TextBody',
        maxLength: 160,
      },
    },
    placeholder: {
      semantic_type: 'text.placeholder',
      token_mapping: 'tokenMap(text.placeholder.*)',
      ui_hints: {
        component: 'FormHint',
        maxLength: 80,
      },
    },
  },

  view_extensions: {
    list: [
      {
        component: 'LabelCell',
        props: {
          field: 'label',
          descriptionField: 'description',
          truncate: true,
        },
      },
    ],
    detail: [
      {
        component: 'DetailHeader',
        position: 'top',
        props: {
          titleField: 'label',
          subtitleField: 'description',
        },
      },
    ],
    form: [
      {
        component: 'FormLabelGroup',
        position: 'before',
        props: {
          labelField: 'label',
          placeholderField: 'placeholder',
        },
      },
    ],
    card: [
      {
        component: 'CardHeader',
        position: 'top',
        props: {
          titleField: 'label',
          supportingField: 'description',
        },
      },
    ],
    inline: [
      {
        component: 'InlineLabel',
        props: {
          field: 'label',
          maxLength: 40,
        },
      },
    ],
  },

  tokens: {
    'text.label.primary.color': 'var(--text-strong)',
    'text.description.secondary.color': 'var(--text-subtle)',
    'text.placeholder.default.color': 'var(--text-muted)',
  },

  dependencies: [] as const,

  metadata: {
    created: '2025-10-12',
    owners: ['Design team', 'Uxcopy team'],
    maturity: 'stable',
    accessibility: {
      keyboard: 'n/a',
      copy: 'required',
    },
    regionsUsed: ['list', 'detail', 'form', 'card', 'timeline', 'inline'],
    examples: ['Ticket', 'Knowledge Article'],
    references: ['Trait Engine Spec v0.1 §2'],
  },
} as const satisfies TraitDefinition;

export default LabelledTrait;
