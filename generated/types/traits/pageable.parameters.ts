// Auto-generated from traits/pageable.parameters.schema.json. Do not edit manually.

/**
 * Controls pagination behavior in list and collection views.
 */
export interface PageableTraitParameters {
  /**
   * Default number of items per page.
   * Generated screens do not use this parameter: their lists show 10 items per page unless
   * your app passes another page size.
   *
   */
  defaultPageSize?: number;
  /**
   * Available page size choices for the user. Must be sorted ascending.
   * Generated screens do not use this parameter: their pagination bar has no page size dropdown.
   *
   *
   * @minItems 1
   */
  pageSizeOptions?: [number, ...number[]];
  /**
   * Whether to display the page size dropdown selector. Generated screens do not use this parameter and show no page size dropdown.
   */
  showPageSizeSelector?: boolean;
  /**
   * Whether to display a "go to page" input for direct page navigation. Generated screens do not use this parameter and show no go-to-page input.
   */
  showGotoPage?: boolean;
  /**
   * Whether to display the item range indicator (e.g., "Showing 26-50 of 312").
   * Generated screens do not use this parameter: setting it to false does not hide their item range.
   *
   */
  showItemRange?: boolean;
}
