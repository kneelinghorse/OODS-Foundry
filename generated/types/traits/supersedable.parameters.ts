// Auto-generated from traits/supersedable.parameters.schema.json. Do not edit manually.

/**
 * Configuration contract for the Supersedable trait: which supersession states a store can write, and which direction it records the lineage pointer in.
 */
export interface SupersedableTraitParameters {
  /**
   * The supersession states this store can actually write. A store that only ever distinguishes a
   * standing record from a replaced one declares two; a decision store declares four because it also
   * retires a decision without replacing it (archived) and marks one as needing review (stale).
   *
   *
   * @minItems 2
   */
  states: [string, string, ...string[]];
  /**
   * The state a newly recorded entry holds before anything replaces it.
   */
  initialState: string;
  /**
   * Which pointer the source of truth writes. forward stores superseded_by on the record that was replaced. backward stores supersedes on the record that replaced it. both stores each. The store may derive the other. An absent pointer reads Not recorded.
   */
  recordedDirection: 'forward' | 'backward' | 'both';
  /**
   * The wording your product uses for a record that has been replaced. OODS Foundry keeps the setting. The badge shows the state's name.
   */
  supersededLabel?: string;
}
