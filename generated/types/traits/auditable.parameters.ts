// Auto-generated from traits/auditable.parameters.schema.json. Do not edit manually.

/**
 * Configuration contract for the Auditable trait's audit trail.
 */
export interface AuditableTraitParameters {
  /**
   * Number of days to retain audit log entries before archival eligibility.
   * Value of 0 means indefinite retention. Does not auto-delete — serves as
   * a policy signal for downstream archival processes.
   *
   */
  retentionDays?: number;
  /**
   * When true, your product requires a reason on every entry. OODS Foundry keeps the setting. Your product checks the reason.
   */
  requireTransitionReason?: boolean;
  /**
   * When true, your product records who made each change. OODS Foundry keeps the setting. The audit display can show actor_id when the entry has no actor name.
   */
  trackActorId?: boolean;
}
