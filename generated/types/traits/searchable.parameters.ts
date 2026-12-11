// Auto-generated from traits/searchable.parameters.schema.json. Do not edit manually.

/**
 * Controls search input behavior in list and collection views.
 */
export interface SearchableTraitParameters {
  /**
   * Placeholder text shown in the search input when empty.
   */
  placeholder?: string;
  /**
   * Debounce delay in milliseconds before the search query is emitted.
   * Prevents excessive re-renders or API calls while the user is typing.
   * Generated screens do not use this parameter: their search boxes have no debounce delay.
   *
   */
  debounceMs?: number;
  /**
   * Minimum number of characters before the search triggers.
   * Prevents overly broad queries on large datasets.
   * Generated screens do not use this parameter: their search boxes have no minimum length.
   *
   */
  minQueryLength?: number;
  /**
   * Whether the search input shows a clear button when non-empty.
   * Generated screens do not use this parameter: a generated React or Vue search box always
   * shows a clear button when it holds text, and an HTML one draws none of its own.
   *
   */
  clearable?: boolean;
}
