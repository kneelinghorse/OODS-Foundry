// Auto-generated from traits/stateful.parameters.schema.json. Do not edit manually.

/**
 * Configuration contract for the Stateful trait's status machine.
 */
export interface StatefulTraitParameters {
  /**
   * Ordered list of valid lifecycle states exposed to consumers. The order is semantic —
   * it represents the typical forward progression (e.g., draft → active → archived).
   * All status values must be one of these states. A badge defaults to the tone, icon and label from OODS
   * Foundry's status tables. An unrecognized state defaults to its own words and a neutral tone, with no icon.
   *
   *
   * @minItems 1
   */
  states: [string, ...string[]];
  /**
   * State assigned when an entity is created. Must be a member of the states parameter.
   * Typically the first entry in the states list (e.g., "draft").
   *
   */
  initialState: string;
  /**
   * Allowed state transition map. Keys are source states; values are arrays of permitted
   * target states, and an empty array marks a final state. Every key and target must be one of
   * the states: an order that names a state the lifecycle lacks is refused. Your product enforces
   * the order and rejects any other move. OODS Foundry keeps it as data, and a generated app keeps
   * it in its own store: its status select offers the current state and the moves allowed from it,
   * its store refuses any other move and any move out of a final state, and Cancel and the declared
   * actions are offered only where the order allows. When omitted, a move between any two states is
   * allowed (open model).
   *
   * Example for a subscription lifecycle:
   *   draft: [active, archived]
   *   active: [paused, archived]
   *   paused: [active, archived]
   *   archived: []
   *
   */
  transitionRules?: {
    /**
     * @minItems 0
     */
    [k: string]: string[];
  } | null;
  /**
   * Named moves a person makes on a record, each to one state of the declared order: its id, the state it
   * moves to (to), the states it is offered from (from; by default every state whose declared targets include to),
   * the verb a person reads (verb), and the event Timestampable records for it (event). It may also name the field its
   * optional note is written to (reasonField), the seat whose _id, _name and _kind fields name who acted when the app
   * is told (bySeat), whether it asks once first (confirm), and the records of the same object that make the same move
   * with it (alsoEnds: { via }). Each action needs transitionRules. A generated screen offers an action only from the
   * states it moves from, and a generated app writes it as one change to its own records when a person asks; it stops
   * nothing. A record whose object declares an action ending it (to a final state) is ended, never deleted, so its
   * detail offers no Delete. A generated standalone detail also offers no Delete while the record is in a final state.
   * Example for a grant:
   *   - { id: revoke, to: revoked, verb: Revoke, event: ended, reasonField: ended_reason, bySeat: ended_by, confirm: true, alsoEnds: { via: within_id } }
   *   - { id: pause, to: paused, verb: Pause, event: paused }
   *   - { id: resume, from: [paused], to: active, verb: Resume, event: resumed }
   *
   */
  actions?:
    | {
        /**
         * The action's id, unique on the object ("revoke").
         */
        id: string;
        /**
         * The state the action moves the record to.
         */
        to: string;
        /**
         * The states it is offered from; by default every state whose declared targets include `to`.
         *
         * @minItems 1
         */
        from?: [string, ...string[]];
        /**
         * The verb a person reads on its button ("Revoke").
         */
        verb: string;
        /**
         * The event Timestampable records for it, one of its recordedEvents.
         */
        event: string;
        /**
         * The field its optional note is written to.
         */
        reasonField?: string;
        /**
         * The seat whose _id, _name and _kind fields name who acted, when the app is told.
         */
        bySeat?: string;
        /**
         * When true, the action asks once, stating what it ends and what goes on, before it is written.
         */
        confirm?: boolean;
        /**
         * Records of the same object whose `via` names this one make the same move with it, each with its own line.
         */
        alsoEnds?: {
          via: string;
        };
      }[]
    | null;
  /**
   * When true, your product requires a human-readable reason in the state_history entry for each change of state.
   * OODS Foundry keeps the setting. Your product checks the reason.
   *
   */
  requireTransitionReason?: boolean;
}
