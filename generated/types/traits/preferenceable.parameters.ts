// Auto-generated from traits/preferenceable.parameters.schema.json. Do not edit manually.

/**
 * Configures namespaces and registry bindings for the Preferenceable trait.
 */
export interface PreferenceableTraitParameters {
  /**
   * Allowed top-level namespaces for preference keys (theme, notifications, display, etc.).
   *
   * @minItems 1
   * @maxItems 12
   */
  namespaces:
    | [string]
    | [string, string]
    | [string, string, string]
    | [string, string, string, string]
    | [string, string, string, string, string]
    | [string, string, string, string, string, string]
    | [string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string, string, string, string];
  /**
   * The version of your product's preference schema. A record's preference_version defaults to it.
   */
  schemaVersion: string;
  /**
   * Whether your product accepts writes outside the declared namespaces. OODS Foundry keeps the setting. It fetches nothing.
   */
  allowUnknownNamespaces?: boolean;
  /**
   * The registry namespace your product uses to find its preference schema and UI schema. OODS Foundry keeps the setting. It fetches nothing.
   */
  registryNamespace?: string;
}
