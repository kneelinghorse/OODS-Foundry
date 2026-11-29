// Auto-generated from traits/archivable.parameters.schema.json. Do not edit manually.

/**
 * Configuration contract for archival behavior.
 */
export type ArchivableTraitParameters = ArchivableTraitParameters1 & ArchivableTraitParameters2;
export type ArchivableTraitParameters1 = {
  [k: string]: unknown;
};

export interface ArchivableTraitParameters2 {
  /**
   * Days your product waits after archival before permanent deletion. OODS Foundry keeps the setting. It purges nothing.
   */
  gracePeriodDays?: number;
  /**
   * Whether your product retains a readable archive history. OODS Foundry keeps the setting.
   */
  retainHistory?: boolean;
  /**
   * Days your product allows an archived record to be restored. OODS Foundry keeps the setting. A generated app can restore at any time.
   */
  restoreWindowDays?: number;
  /**
   * Days your product keeps a soft-deleted record before permanently deleting it. OODS Foundry keeps the setting. It purges nothing.
   */
  softDeleteDuration?: number;
  /**
   * Whether your product allows partial restoration. OODS Foundry keeps the setting.
   */
  allowPartialRestore?: boolean;
}
