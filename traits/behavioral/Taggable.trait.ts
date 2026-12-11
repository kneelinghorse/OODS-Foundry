import type { TraitDefinition } from '../../src/core/trait-definition.ts';

export const TAGGABLE_DEFAULT_MAX_TAGS = 10 as const;

export type SynonymResolution = 'none' | 'suggest' | 'auto';

const TaggableTrait = {
  trait: {
    name: 'Taggable',
    version: '2.0.2',
    description:
      'Adds configurable tag management with guardrails for custom authoring, taxonomy alignment, ' +
      'and tag governance. Supports moderation workflows and synonym resolution.',
    category: 'behavioral',
    tags: ['tagging', 'classification', 'metadata', 'discovery', 'governance', 'taxonomy'],
  },

  parameters: [
    {
      "name": "maxTags",
      "type": "number",
      "required": false,
      "description": "Maximum number of tags that can be attached to an entity.\nGenerated tag inputs do not use this parameter: they set no limit on the number of tags.\n",
      "default": 10,
      "validation": {
        "minimum": 1,
        "maximum": 64
      }
    },
    {
      "name": "allowCustomTags",
      "type": "boolean",
      "required": false,
      "description": "Whether editors may author tags outside of the approved allow list. When false,\nonly tags from allowedTags are permitted. When true with allowedTags present,\nthe allow list serves as suggestions rather than a constraint.\nGenerated tag inputs do not use this parameter: they accept any tag.\n",
      "default": true
    },
    {
      "name": "allowedTags",
      "type": "string[]",
      "required": false,
      "description": "Curated allow list of permitted tags. Behavior depends on allowCustomTags:\n- allowCustomTags=false: Only these tags are permitted (strict mode).\n- allowCustomTags=true: These tags serve as suggestions rather than a constraint.\nGenerated tag inputs do not use this list: they neither suggest nor restrict tags.\n",
      "validation": {
        "minItems": 1,
        "uniqueItems": true,
        "items": {
          "minLength": 1,
          "maxLength": 64
        }
      }
    },
    {
      "name": "caseSensitive",
      "type": "boolean",
      "required": false,
      "description": "Whether tag comparisons should treat casing as significant.",
      "default": false
    },
    {
      "name": "tagMinLength",
      "type": "number",
      "required": false,
      "description": "Minimum character length for a tag value. Prevents single-character or empty tags\nthat add noise to the taxonomy. Applied to both custom and allow-list tags.\nGenerated tag inputs do not use this parameter: they set no minimum length.\n",
      "default": 2,
      "validation": {
        "minimum": 1,
        "maximum": 32
      }
    },
    {
      "name": "tagMaxLength",
      "type": "number",
      "required": false,
      "description": "Maximum character length for a tag value. Prevents excessively long tags that\nbreak UI layouts and reduce readability.\nGenerated tag inputs do not use this parameter: they set no maximum length.\n",
      "default": 64,
      "validation": {
        "minimum": 1,
        "maximum": 256
      }
    },
    {
      "name": "allowTagModeration",
      "type": "boolean",
      "required": false,
      "description": "When true, newly created custom tags enter a \"pending\" state and require approval\nfrom a moderator before becoming visible to other users. Tags from the allowedTags\nlist are pre-approved and skip moderation. Useful for public-facing taxonomies where\ntag quality matters. Generated screens do not use this parameter: they have no\npending state and no approval step.\n",
      "default": false
    },
    {
      "name": "synonymResolution",
      "type": "string",
      "required": false,
      "description": "Controls how synonym/alias tags are handled:\n- none: No synonym resolution. Tags are stored as-is.\n- suggest: When a tag matches a known synonym, the UI suggests the canonical form\n  but allows the original.\n- auto: Tags matching known synonyms are automatically replaced with the canonical\n  form on save. Requires a synonym map in tag_metadata.\nGenerated screens do not use this parameter: they neither suggest nor replace synonyms.\n",
      "default": "none",
      "validation": {
        "enum": [
          "none",
          "suggest",
          "auto"
        ]
      }
    }
  ],

  schema: {
    tags: {
      type: 'string[]',
      required: false,
      description: 'Ordered list of tags assigned to the entity.',
      default: [],
      validation: {
        maxItems: 64,
      },
    },
    tag_count: {
      type: 'number',
      required: true,
      description: 'Computed number of tags assigned to the entity.',
      default: 0,
      validation: {
        minimum: 0,
      },
    },
    tag_metadata: {
      type: 'string',
      required: false,
      description:
        'Per-tag governance metadata (JSON array). Entries: tag, created_at, created_by, usage_count, ' +
        'moderation_status, canonical_form.',
      default: '[]',
    },
  },

  semantics: {
    tags: {
      semantic_type: 'taxonomy.tag.collection',
      token_mapping: 'tokenMap(taxonomy.tag.*)',
      ui_hints: {
        component: 'TagCollection',
        allowCreateParameter: 'allowCustomTags',
        allowListParameter: 'allowedTags',
        caseSensitiveParameter: 'caseSensitive',
      },
    },
    tag_count: {
      semantic_type: 'metric.collection.count',
      token_mapping: 'tokenMap(taxonomy.tag.count)',
      ui_hints: {
        component: 'MetricBadge',
        format: 'integer',
      },
    },
    tag_metadata: {
      semantic_type: 'taxonomy.tag.governance',
      token_mapping: 'computed',
      ui_hints: {
        component: 'TagGovernancePanel',
      },
    },
  },

  view_extensions: {
    list: [
      {
        component: 'TagPills',
        props: {
          field: 'tags',
          maxVisible: 3,
          overflowLabel: '+{{ tag_count }}',
        },
      },
    ],
    detail: [
      {
        component: 'TagSummary',
        position: 'top',
        props: {
          field: 'tags',
          countField: 'tag_count',
        },
      },
    ],
    form: [
      {
        component: 'TagInput',
        position: 'top',
        props: {
          field: 'tags',
          maxTagsParameter: 'maxTags',
          allowCustomParameter: 'allowCustomTags',
          allowListParameter: 'allowedTags',
          minLengthParameter: 'tagMinLength',
          maxLengthParameter: 'tagMaxLength',
          synonymParameter: 'synonymResolution',
        },
      },
    ],
    card: [
      {
        component: 'TagPills',
        position: 'after',
        props: {
          field: 'tags',
          maxVisible: 3,
          overflowLabel: '+{{ tag_count }}',
        },
      },
    ],
  },

  tokens: {
    'taxonomy.tag.chip.bg': 'var(--surface-tag-bg)',
    'taxonomy.tag.chip.text': 'var(--surface-tag-text)',
    'taxonomy.tag.chip.border': 'var(--sys-border-default)',
    'taxonomy.tag.chip.hover.bg': 'var(--sys-surface-hover)',
    'taxonomy.tag.chip.pending.bg': 'var(--sys-status-warning-surface)',
    'taxonomy.tag.chip.pending.text': 'var(--sys-status-warning-text)',
    'taxonomy.tag.summary.count': 'var(--text-subtle)',
    'taxonomy.tag.input.border': 'var(--sys-border-default)',
    'taxonomy.tag.input.focus.border': 'var(--sys-border-focus)',
  },

  dependencies: [] as const,

  metadata: {
    created: '2025-10-12',
    updated: '2026-02-28',
    owners: ['Design team', 'Taxonomy team'],
    maturity: 'stable',
    accessibility: {
      keyboard:
        'TagInput: Type to filter, Enter to confirm, Backspace to remove last, ' +
        'Arrow keys for autocomplete, Escape to dismiss, Tab to exit.',
      screenreader:
        'Tag list announced as group with count. Pending tags announce moderation status. ' +
        'TagInput announces suggestion count on keystroke.',
    },
    regionsUsed: ['list', 'detail', 'form', 'card'],
    examples: ['Knowledge Article', 'Incident', 'Product', 'Media'],
    references: ['Trait Engine Spec v0.1 section 2'],
  },
} as const satisfies TraitDefinition;

export default TaggableTrait;
