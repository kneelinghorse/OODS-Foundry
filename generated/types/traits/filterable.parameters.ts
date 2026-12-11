// Auto-generated from traits/filterable.parameters.schema.json. Do not edit manually.

/**
 * Controls multi-facet filtering behavior in list and collection views.
 */
export interface FilterableTraitParameters {
  /**
   * When filter changes should take effect:
   * - immediate: Filters apply as soon as the user changes a value.
   * - batch: Filters accumulate until the user clicks an explicit "Apply" button.
   * Generated screens do not use this parameter: their filter panel has no "Apply" button.
   *
   */
  filterMode?: 'immediate' | 'batch';
  /**
   * Maximum number of simultaneous active filters. 0 means unlimited.
   * Generated screens do not use this parameter: a generated list filters by at most one field.
   *
   */
  maxActiveFilters?: number;
  /**
   * Whether to display a badge showing the number of active filters.
   * Generated screens do not use this parameter: a generated filter panel shows the number of
   * active filters whenever any are active.
   *
   */
  showFilterCount?: boolean;
  /**
   * Whether filter panel sections can be collapsed individually.
   * Generated screens do not use this parameter: their filter sections cannot be collapsed.
   *
   */
  collapsible?: boolean;
}
