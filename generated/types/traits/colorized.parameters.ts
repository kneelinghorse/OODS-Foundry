// Auto-generated from traits/colorized.parameters.schema.json. Do not edit manually.

/**
 * Configuration contract for Colorized trait semantics.
 */
export interface ColorizedTraitParameters {
  /**
   * Semantic tone keys that define the palette of status colors available to this object. Each key maps to the --sys-status-{tone}-surface, -border, -text and -icon tokens. Must be a subset of the canonical tones defined in the status token layer.
   *
   * @minItems 1
   * @maxItems 8
   */
  colorStates:
    | ['neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical']
    | [
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical',
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical'
      ]
    | [
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical',
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical',
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical'
      ]
    | [
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical',
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical',
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical',
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical'
      ]
    | [
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical',
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical',
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical',
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical',
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical'
      ]
    | [
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical',
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical',
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical',
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical',
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical',
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical'
      ]
    | [
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical',
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical',
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical',
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical',
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical',
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical',
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical'
      ]
    | [
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical',
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical',
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical',
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical',
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical',
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical',
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical',
        'neutral' | 'info' | 'accent' | 'success' | 'warning' | 'critical'
      ];
  /**
   * The contrast target your product sets for this object's status colours, AA or AAA. OODS Foundry keeps the setting. Status colours are graded at AA. AAA is never graded.
   */
  contrastLevel?: 'AA' | 'AAA';
  /**
   * The token resolution your product chooses for a tone. semantic uses system status tokens and custom uses object-specific component tokens. OODS Foundry keeps the setting.
   */
  colorMode?: 'semantic' | 'custom';
  /**
   * The tone your product chooses when a status cannot be resolved. OODS Foundry keeps the setting. A status badge placed by another trait falls back to neutral.
   */
  fallbackTone?: 'neutral' | 'info';
}
