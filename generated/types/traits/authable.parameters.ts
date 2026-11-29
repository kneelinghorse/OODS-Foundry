// Auto-generated from traits/authable.parameters.schema.json. Do not edit manually.

/**
 * Configures default roles and hierarchy traversal guardrails for the Authable RBAC trait (R21.2 Part 2.2 & 3.1).
 */
export interface AuthableTraitParameters {
  /**
   * The role your product gives a new member when none is chosen. OODS Foundry keeps the setting.
   */
  defaultRoleId?: string;
  /**
   * How deep your product follows role hierarchies when it works out permissions. OODS Foundry keeps the setting.
   */
  hierarchyDepthLimit?: number;
}
