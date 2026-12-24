import type { TraitDefinition } from '../../src/core/trait-definition.ts';

export const STATEFUL_STATES = ['draft', 'active', 'paused', 'archived'] as const;

export type StatefulState = (typeof STATEFUL_STATES)[number];

export type TransitionRules = Record<string, string[]>;

const StatefulTrait = {
  trait: {
    name: 'Stateful',
    version: '2.5.3',
    description:
      'Normalizes lifecycle state transitions, exposes canonical status semantics, and provides ' +
      'optional transition governance for production workflows.',
    category: 'lifecycle',
    tags: ['lifecycle', 'status', 'workflow', 'state', 'governance', 'audit'],
  },

  parameters: [
    {
      "name": "states",
      "type": "string[]",
      "required": true,
      "description": "Ordered list of valid lifecycle states exposed to consumers. The order is semantic —\nit represents the typical forward progression (e.g., draft → active → archived).\nAll status values must be one of these states. A badge defaults to the tone, icon and label from OODS\nFoundry's status tables. An unrecognized state defaults to its own words and a neutral tone, with no icon.\n",
      "default": [
        "draft",
        "active",
        "paused",
        "archived"
      ]
    },
    {
      "name": "initialState",
      "type": "string",
      "required": true,
      "description": "State assigned when an entity is created. Must be a member of the states parameter.\nTypically the first entry in the states list (e.g., \"draft\").\n",
      "default": "draft",
      "validation": {
        "enumFromParameter": "states"
      }
    },
    {
      "name": "transitionRules",
      "type": "Record<string, string[]>",
      "required": false,
      "description": "Allowed state transition map. Keys are source states; values are arrays of permitted\ntarget states, and an empty array marks a final state. Every key and target must be one of\nthe states: an order that names a state the lifecycle lacks is refused. Your product enforces\nthe order and rejects any other move. OODS Foundry keeps it as data, and a generated app keeps\nit in its own store: its status select offers the current state and the moves allowed from it,\nits store refuses any other move and any move out of a final state, and Cancel and the declared\nactions are offered only where the order allows. When omitted, a move between any two states is\nallowed (open model).\n\nExample for a subscription lifecycle:\n  draft: [active, archived]\n  active: [paused, archived]\n  paused: [active, archived]\n  archived: []\n",
      "default": null
    },
    {
      "name": "actions",
      "type": "object[]",
      "required": false,
      "description": "Named moves a person makes on a record, each to one state of the declared order: its id, the state it\nmoves to (to), the states it is offered from (from; by default every state whose declared targets include to),\nthe verb a person reads (verb), and the event Timestampable records for it (event). It may also name the field its\noptional note is written to (reasonField), the seat whose _id, _name and _kind fields name who acted when the app\nis told (bySeat), whether it asks once first (confirm), and the records of the same object that make the same move\nwith it (alsoEnds: { via }). Each action needs transitionRules. A generated screen offers an action only from the\nstates it moves from, and a generated app writes it as one change to its own records when a person asks; it stops\nnothing. A record whose object declares an action ending it (to a final state) is ended, never deleted, so its\ndetail offers no Delete. A generated standalone detail also offers no Delete while the record is in a final state.\nExample for a grant:\n  - { id: revoke, to: revoked, verb: Revoke, event: ended, reasonField: ended_reason, bySeat: ended_by, confirm: true, alsoEnds: { via: within_id } }\n  - { id: pause, to: paused, verb: Pause, event: paused }\n  - { id: resume, from: [paused], to: active, verb: Resume, event: resumed }\n",
      "default": null
    },
    {
      "name": "requireTransitionReason",
      "type": "boolean",
      "required": false,
      "description": "When true, your product requires a human-readable reason in the state_history entry for each change of state.\nOODS Foundry keeps the setting. Your product checks the reason.\n",
      "default": false
    }
  ],

  schema: {
    status: {
      type: 'string',
      required: true,
      description:
        'Canonical lifecycle state. Consumed by Colorized for visual tokens and by view extensions for rendering.',
      validation: {
        enumFromParameter: 'states',
      },
    },
    state_history: {
      type: 'StateTransition[]',
      required: false,
      description:
        'Chronological log of what happened to the record: lines with title, from, to, at, actor_id, reason and transition_metadata. ' +
        'The detail page and the timeline print every line. No page shows transition_metadata.',
      default: [],
    },
    allowed_transitions: {
      type: 'string[]',
      required: false,
      description:
        'Materialized next states the product allows from the current status, written by the product from transitionRules. ' +
        'Listed by StatusTimeline; a generated StatusSelector offers the current state and the moves transitionRules allows.',
      default: [],
    },
  },

  semantics: {
    status: {
      semantic_type: 'status.state',
      token_mapping: 'tokenMap(status.state.*)',
      ui_hints: {
        component: 'StatusBadge',
        showIcon: true,
      },
    },
    state_history: {
      semantic_type: 'timeline.state_transition',
      token_mapping: 'tokenMap(timeline.status.*)',
      ui_hints: {
        component: 'StatusTimeline',
        collapseWhenEmpty: true,
      },
    },
    allowed_transitions: {
      semantic_type: 'status.navigation',
      token_mapping: 'computed',
      ui_hints: {
        component: 'StatusSelector',
        description: 'The next states the product allows, as the product writes them; listed on the detail page, never used to disable an option.',
      },
    },
  },

  view_extensions: {
    list: [
      {
        component: 'StatusBadge',
        props: {
          field: 'status',
          tone: 'lifecycle',
        },
      },
    ],
    detail: [
      {
        component: 'StatusTimeline',
        position: 'top',
        priority: 40,
        props: {
          field: 'status',
          historyField: 'state_history',
          statesParameter: 'states',
          showActorId: true,
          showReason: true,
        },
      },
    ],
    form: [
      {
        component: 'StatusSelector',
        position: 'top',
        props: {
          field: 'status',
          optionsParameter: 'states',
          initialParameter: 'initialState',
          allowedTransitionsField: 'allowed_transitions',
          requireReasonParameter: 'requireTransitionReason',
        },
      },
    ],
    card: [
      {
        component: 'StatusBadge',
        position: 'before',
        props: {
          field: 'status',
          variant: 'subtle',
        },
      },
    ],
  },

  tokens: {
    'status.state.default.bg': 'var(--status-neutral-bg)',
    'status.state.default.text': 'var(--status-neutral-text)',
    'status.timeline.connector': 'var(--border-subtle)',
    'status.timeline.node.bg': 'var(--sys-surface-raised)',
    'status.timeline.node.border': 'var(--sys-border-default)',
    'status.timeline.actor.text': 'var(--sys-text-secondary)',
    'status.timeline.reason.text': 'var(--sys-text-tertiary)',
    'status.timeline.reason.bg': 'var(--sys-surface-neutral)',
  },

  dependencies: [] as const,

  metadata: {
    created: '2025-10-12',
    updated: '2026-11-16',
    owners: ['Design team', 'Engineering team'],
    maturity: 'stable',
    accessibility: {
      keyboard:
        'StatusSelector is a labelled native select: arrow keys move through the states it offers, the current state and ' +
        'the moves the declared order allows (every state where none is declared). It disables none.',
      screenreader:
        'StatusBadge exposes the state as visible text ("Active"). ' +
        'StateTransitionEvent entries announce from-state, to-state, actor, and reason.',
    },
    regionsUsed: ['list', 'detail', 'form', 'card'],
    examples: ['Subscription', 'Project Workflow', 'Order', 'User', 'Invoice'],
    references: [
      'Trait Engine Spec v0.1 section 2',
      'src/components/statusables/statusRegistry.ts',
      'tokens/maps/saas-billing.status-map.json',
    ],
  },
} as const satisfies TraitDefinition;

export default StatefulTrait;
