// Auto-generated from traits/cancellable.parameters.schema.json. Do not edit manually.

/**
 * Parameter contract for traits that add cancellation workflows.
 */
export type CancellableTraitParameters = CancellableTraitParameters1 & CancellableTraitParameters2;
export type CancellableTraitParameters1 = {
  [k: string]: unknown;
};

export interface CancellableTraitParameters2 {
  /**
   * Whether your product allows cancellation after activation. OODS Foundry keeps the setting. A generated app uses the declared lifecycle order when present, or its fallback state rules otherwise. Archived records cannot be cancelled.
   */
  allowCancellationAfterStart?: boolean;
  /**
   * Hours after activation during which your product permits cancellation. OODS Foundry keeps the setting. A generated app uses the declared lifecycle order when present, or its fallback state rules otherwise. Archived records cannot be cancelled.
   */
  cancellationWindowHours?: number;
  /**
   * Whether a structured cancellation reason must be supplied by the actor.
   */
  requireReason?: boolean;
  /**
   * Allow list of valid cancellation reason codes when requireReason is true.
   *
   * @minItems 1
   */
  allowedReasons?: [string, ...string[]];
}
