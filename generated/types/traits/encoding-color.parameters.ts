// Auto-generated from traits/encoding-color.parameters.schema.json. Do not edit manually.

export interface EncodingColorTraitParameters {
  /**
   * Palette categories that this encoding may leverage.
   *
   * @minItems 1
   */
  supportedSchemes: ['categorical' | 'sequential' | 'diverging', ...('categorical' | 'sequential' | 'diverging')[]];
  /**
   * Palette category used when author does not specify.
   */
  defaultScheme: 'categorical' | 'sequential' | 'diverging';
  /**
   * Non-color fallback used to satisfy equivalence rules.
   */
  redundancyMechanism: 'texture' | 'shape' | 'label';
  /**
   * Target contrast ratio between adjacent categories, recorded in the encoding definition.
   */
  minContrast?: number;
  /**
   * Which graphical channel color touches (fill vs stroke).
   */
  channel?: 'fill' | 'stroke';
  /**
   * JSON-encoded Cartesian viz_render input fragment for the governed authoring recipes. Data rows remain a consumer operand.
   */
  renderIntent?: string;
}
