// Auto-generated from traits/sortable.parameters.schema.json. Do not edit manually.

/**
 * Controls column sorting behavior in list and table views.
 */
export interface SortableTraitParameters {
  /**
   * The field name to sort by on initial load. Empty means no default sort.
   * A generated sort control starts with no sort applied, whatever this says.
   *
   */
  defaultSortField?: string;
  /**
   * Default sort direction on initial load. A generated sort control starts with no sort applied, whatever this says.
   */
  defaultSortDirection?: 'asc' | 'desc';
  /**
   * List of field names that support sorting. When empty, all fields in the schema are
   * considered sortable. Generated list screens show one sort control, not one per field.
   *
   */
  sortableFields?: string[];
  /**
   * When true, sort cycles through ascending → descending → none (unsorted).
   * When false, sort toggles between ascending and descending only.
   *
   */
  triStateSort?: boolean;
}
