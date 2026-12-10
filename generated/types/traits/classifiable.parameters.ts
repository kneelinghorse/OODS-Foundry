// Auto-generated from traits/classifiable.parameters.schema.json. Do not edit manually.

/**
 * Configures taxonomy vs tag vs hybrid classification behavior.
 */
export interface ClassifiableTraitParameters {
  /**
   * taxonomy = hierarchical only, tag = folksonomy only, hybrid = WordPress three-table pattern.
   *
   */
  classification_mode: 'taxonomy' | 'tag' | 'hybrid';
  /**
   * How your product stores its category hierarchy. OODS Foundry keeps the setting.
   */
  hierarchy_storage_model?: 'adjacency_list' | 'materialized_path' | 'closure_table';
  /**
   * Whether your product curates tags, accepts freeform tags or requires moderation. OODS Foundry keeps the setting.
   */
  tag_policy?: 'locked' | 'moderated' | 'open';
  /**
   * How many tags your product allows on a record. OODS Foundry keeps the setting.
   */
  max_tags?: number;
  /**
   * Whether your product requires a primary category. OODS Foundry keeps the setting.
   */
  require_primary_category?: boolean;
}
