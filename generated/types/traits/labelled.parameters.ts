// Auto-generated from traits/labelled.parameters.schema.json. Do not edit manually.

/**
 * Configures label, description, and copy variant constraints for authored objects.
 */
export interface LabelledTraitParameters {
  /**
   * Maximum label length in generated text inputs.
   */
  maxLabelLength?: number;
  /**
   * Maximum description length in generated text controls.
   */
  maxDescriptionLength?: number;
  /**
   * When true, generated forms require a description.
   *
   */
  requireDescription?: boolean;
  /**
   * Named copy variants available for context-sensitive rendering.
   * "primary" is the default label. Additional variants (e.g., "short", "formal")
   * can be used for list truncation, exports, or formal documents.
   * Generated screens do not use this parameter and show no copy variant.
   *
   *
   * @minItems 1
   */
  copyVariants?: [string, ...string[]];
}
