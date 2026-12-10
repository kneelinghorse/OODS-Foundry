// Auto-generated from traits/layout-layer.parameters.schema.json. Do not edit manually.

export interface LayoutLayerTraitParameters {
  /**
   * Blend/composite mode applied across stacked marks.
   */
  blendMode?: 'normal' | 'multiply' | 'screen' | 'overlay';
  /**
   * Whether interaction predicates propagate across all layers.
   */
  syncInteractions?: boolean;
  /**
   * Channels whose scales remain synchronized across layers.
   */
  sharedChannels?: ('x' | 'y' | 'color' | 'size' | 'shape' | 'detail')[];
  /**
   * Optional list describing explicit bottom→top layer ordering. Entries name layers by mark options.id when set (preferred — repeated same-trait marks need distinct ids to be addressable), else by mark trait.
   */
  orderHint?: string[];
  /**
   * Projection hint for adapters when layering across spaces.
   */
  projection?: 'cartesian' | 'polar' | 'radial';
}
