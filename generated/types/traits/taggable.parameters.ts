// Auto-generated from traits/taggable.parameters.schema.json. Do not edit manually.

/**
 * Controls how tags can be attached to composed objects.
 */
export type TaggableTraitParameters = TaggableTraitParameters1 & TaggableTraitParameters2;
export type TaggableTraitParameters1 = {
  [k: string]: unknown;
};

export interface TaggableTraitParameters2 {
  /**
   * Maximum number of tags that can be attached to an entity.
   * Generated tag inputs do not use this parameter: they set no limit on the number of tags.
   *
   */
  maxTags?: number;
  /**
   * Whether editors may author tags outside of the approved allow list. When false,
   * only tags from allowedTags are permitted. When true with allowedTags present,
   * the allow list serves as suggestions rather than a constraint.
   * Generated tag inputs do not use this parameter: they accept any tag.
   *
   */
  allowCustomTags?: boolean;
  /**
   * Curated allow list of permitted tags. Behavior depends on allowCustomTags:
   * - allowCustomTags=false: Only these tags are permitted (strict mode).
   * - allowCustomTags=true: These tags serve as suggestions rather than a constraint.
   * Generated tag inputs do not use this list: they neither suggest nor restrict tags.
   *
   *
   * @minItems 1
   */
  allowedTags?: [string, ...string[]];
  /**
   * Whether tag comparisons should treat casing as significant.
   */
  caseSensitive?: boolean;
  /**
   * Minimum character length for a tag value. Prevents single-character or empty tags
   * that add noise to the taxonomy. Applied to both custom and allow-list tags.
   * Generated tag inputs do not use this parameter: they set no minimum length.
   *
   */
  tagMinLength?: number;
  /**
   * Maximum character length for a tag value. Prevents excessively long tags that
   * break UI layouts and reduce readability.
   * Generated tag inputs do not use this parameter: they set no maximum length.
   *
   */
  tagMaxLength?: number;
  /**
   * When true, newly created custom tags enter a "pending" state and require approval
   * from a moderator before becoming visible to other users. Tags from the allowedTags
   * list are pre-approved and skip moderation. Useful for public-facing taxonomies where
   * tag quality matters. Generated screens do not use this parameter: they have no
   * pending state and no approval step.
   *
   */
  allowTagModeration?: boolean;
  /**
   * Controls how synonym/alias tags are handled:
   * - none: No synonym resolution. Tags are stored as-is.
   * - suggest: When a tag matches a known synonym, the UI suggests the canonical form
   *   but allows the original.
   * - auto: Tags matching known synonyms are automatically replaced with the canonical
   *   form on save. Requires a synonym map in tag_metadata.
   * Generated screens do not use this parameter: they neither suggest nor replace synonyms.
   *
   */
  synonymResolution?: 'none' | 'suggest' | 'auto';
}
