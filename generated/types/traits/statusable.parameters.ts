// Auto-generated from traits/statusable.parameters.schema.json. Do not edit manually.

/**
 * Configuration contract for the Statusable visual presentation trait.
 */
export interface StatusableTraitParameters {
  /**
   * The domains named in the status table. The shared component table has two domains, subscription and invoice.
   *
   * @minItems 1
   */
  domains: [string, ...string[]];
  /**
   * The tone aliases your product uses for status values. OODS Foundry keeps the setting.
   */
  toneAliases?: {
    [k: string]: 'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical';
  } | null;
  /**
   * The tone your product chooses for an unknown status. OODS Foundry keeps the setting. The shared component table uses neutral.
   */
  defaultTone?: 'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical';
}
