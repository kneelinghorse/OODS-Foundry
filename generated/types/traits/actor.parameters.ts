// Auto-generated from traits/actor.parameters.schema.json. Do not edit manually.

/**
 * Configuration contract for the Actor trait: what every record of the object is when it acts.
 */
export interface ActorTraitParameters {
  /**
   * What every record of this object is when it acts: person (someone's own account), agent (software that acts,
   * on its own behalf or for someone) or system (the product itself, such as a scheduled job). An agent is marked
   * "Agent" in lists, cards and its own page.
   *
   */
  kind: 'person' | 'agent' | 'system';
}
