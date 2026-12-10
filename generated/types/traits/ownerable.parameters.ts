// Auto-generated from traits/ownerable.parameters.schema.json. Do not edit manually.

/**
 * Configuration contract for ownership governance metadata.
 */
export interface OwnerableTraitParameters {
  /**
   * Allow list of principals permitted to own the entity.
   *
   * @minItems 1
   */
  ownerTypes: [string, ...string[]];
  /**
   * Default owner type applied when authoring new records.
   */
  primaryOwnerType?: string;
  /**
   * Whether your product allows ownership transfer. OODS Foundry keeps the setting.
   */
  allowTransfer?: boolean;
}
