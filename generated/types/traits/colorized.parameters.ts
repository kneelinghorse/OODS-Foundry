// Auto-generated from traits/colorized.parameters.schema.json. Do not edit manually.

/**
 * Configuration contract for Colorized trait semantics.
 */
export interface ColorizedTraitParameters {
  /**
   * Semantic tone keys defining the palette of status colors. Maps to --cmp-status-{tone}-* tokens.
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
