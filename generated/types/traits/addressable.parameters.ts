// Auto-generated from traits/addressable.parameters.schema.json. Do not edit manually.

/**
 * Configures the multi-role Addressable trait.
 */
export type AddressableTraitParameters = AddressableTraitParameters1 & AddressableTraitParameters2;
export type AddressableTraitParameters1 = {
  [k: string]: unknown;
};

export interface AddressableTraitParameters2 {
  /**
   * Ordered list of supported address roles (billing, shipping, warehouse, etc.).
   *
   * @minItems 1
   * @maxItems 16
   */
  roles:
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
    | [string, string, string, string, string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string, string, string, string, string, string]
    | [
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string
      ]
    | [
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string
      ];
  /**
   * The role your product shows first when a record names none. OODS Foundry checks that it is one of roles.
   */
  defaultRole?: string;
  /**
   * Whether your product lets people add roles beyond those declared. OODS Foundry keeps the setting. Its form has no role control.
   */
  allowDynamicRoles?: boolean;
}
