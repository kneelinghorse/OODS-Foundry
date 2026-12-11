import type { TraitDefinition } from '../../src/core/trait-definition.ts';

export const COLORIZED_TONES = [
  'neutral',
  'info',
  'accent',
  'success',
  'warning',
  'critical',
] as const;

/** @deprecated Use COLORIZED_TONES instead. */
export const COLORIZED_STATES = COLORIZED_TONES;

export type ColorizedTone = (typeof COLORIZED_TONES)[number];
export type ContrastLevel = 'AA' | 'AAA';
export type ColorMode = 'semantic' | 'custom';

const ColorizedTrait = {
  trait: {
    name: 'Colorized',
    version: '2.0.6',
    description:
      "A status's tone and its colour tokens, kept as fields of an object.",
    category: 'visual',
    tags: ['color', 'semantic', 'status', 'theming', 'accessibility', 'oklch', 'tokens'],
  },

  parameters: [
    {
      "name": "colorStates",
      "type": "string[]",
      "required": true,
      "description": "Semantic tone keys that define the palette of status colors available to this object. Each key maps to the --sys-status-{tone}-surface, -border, -text and -icon tokens. Must be a subset of the canonical tones defined in the status token layer.",
      "default": [
        "neutral",
        "info",
        "success",
        "warning",
        "critical"
      ],
      "validation": {
        "items": {
          "enum": [
            "neutral",
            "info",
            "accent",
            "success",
            "warning",
            "critical"
          ]
        }
      }
    },
    {
      "name": "contrastLevel",
      "type": "string",
      "required": false,
      "description": "The contrast target your product sets for this object's status colours, AA or AAA. OODS Foundry keeps the setting. Status colours are graded at AA. AAA is never graded.",
      "default": "AA",
      "validation": {
        "enum": [
          "AA",
          "AAA"
        ]
      }
    },
    {
      "name": "colorMode",
      "type": "string",
      "required": false,
      "description": "The token resolution your product chooses for a tone. semantic uses system status tokens and custom uses object-specific component tokens. OODS Foundry keeps the setting.",
      "default": "semantic",
      "validation": {
        "enum": [
          "semantic",
          "custom"
        ]
      }
    },
    {
      "name": "fallbackTone",
      "type": "string",
      "required": false,
      "description": "The tone your product chooses when a status cannot be resolved. OODS Foundry keeps the setting. A status badge placed by another trait falls back to neutral.",
      "default": "neutral",
      "validation": {
        "enum": [
          "neutral",
          "info",
          "accent",
          "success",
          "warning",
          "critical"
        ]
      }
    }
  ],

  schema: {
    color_state: {
      type: 'string',
      required: true,
      description: 'Active semantic tone key derived from the current Stateful status.',
      validation: {
        enumFromParameter: 'colorStates',
      },
    },
    resolved_token_set: {
      type: 'object',
      required: false,
      description:
        'Materialized CSS custom property map for the active color_state (surface, border, text, icon). Computed at render time.',
      validation: {
        computed: true,
        properties: ['surface', 'border', 'text', 'icon'],
      },
    },
    accessibility_label: {
      type: 'string',
      required: false,
      description:
        'Accessible text for the color state, for example “Critical” for critical.',
      validation: {
        computed: true,
      },
    },
  },

  semantics: {
    color_state: {
      semantic_type: 'status.visual',
      token_mapping: 'tokenMap(status.state.*)',
      ui_hints: {
        component: 'ColorTokenBadge',
        parameterSource: 'colorStates',
      },
    },
    resolved_token_set: {
      semantic_type: 'status.visual.tokens',
      token_mapping: 'computed',
      ui_hints: {
        component: 'internal',
      },
    },
  },

  view_extensions: {
    list: [
      {
        component: 'ColorSwatch',
        props: {
          field: 'color_state',
          size: 'sm',
        },
      },
    ],
    detail: [
      {
        component: 'StatusColorLegend',
        position: 'top',
        props: {
          parameter: 'colorStates',
          badgeField: 'color_state',
          showTokenReferences: true,
        },
      },
    ],
    form: [
      {
        component: 'ColorStatePicker',
        position: 'top',
        props: {
          parameter: 'colorStates',
          field: 'color_state',
        },
      },
    ],
    card: [
      {
        component: 'ColorizedBadge',
        position: 'before',
        props: {
          field: 'color_state',
          tone: 'status',
          showIcon: true,
        },
      },
    ],
  },

  tokens: {
    'status.state.badge.radius': 'var(--radius-md)',
    'status.state.badge.gap': 'var(--space-1)',
    'status.state.badge.icon.size': 'var(--size-2)',
  },

  dependencies: [
    {
      trait: 'Stateful',
      optional: false,
    },
  ] as const,

  metadata: {
    changelog: [
      { version: '2.0.3', date: '2026-11-27', description: 'Records 2.0.1 and 2.0.2 in its change history.' },
      { version: '2.0.2', date: '2026-11-23', description: 'Describes the accessible label with its supported critical state, and names the card’s ColorizedBadge and the form’s ColorStatePicker.' },
      { version: '2.0.1', date: '2026-11-23', description: 'Uses “Past due” as its example, and describes the badge’s visible state text and the keyboard controls it places.' },
    ],
    created: '2025-10-12',
    updated: '2026-11-27',
    owners: ['Design team', 'Engineering team'],
    maturity: 'stable',
    accessibility: {
      keyboard: 'The form’s ColorStatePicker has a labelled native select. Tab moves focus to the enabled control and the arrow keys choose a state.',
      screenreader: 'The card’s ColorizedBadge shows its label or state as text. The form’s ColorStatePicker exposes a native select labelled “Color state”.',
      colorBlind:
        'All status badges MUST include icon+text alongside color. Ensures deuteranopia/protanopia/tritanopia safety.',
      contrastEnforcement:
        'Build-time: tokens:guardrails checks OKLCH delta-L >= 10, delta-C <= 0.04. ' +
        'Design-time: text-on-surface meets contrastLevel (4.5:1 AA, 7:1 AAA).',
    },
    regionsUsed: ['list', 'detail', 'form', 'card'],
    examples: ['Incident', 'Release', 'Subscription', 'Invoice'],
    references: [
      'Trait Engine Spec v0.1 section 2',
      'WCAG 2.1 SC 1.4.1 — Use of Color',
      'WCAG 2.1 SC 1.4.3 — Contrast (Minimum)',
      'WCAG 2.1 SC 1.4.11 — Non-text Contrast',
      'src/components/statusables/statusRegistry.ts',
    ],
  },
} as const satisfies TraitDefinition;

export default ColorizedTrait;
