// Auto-generated from traits/assessable.parameters.schema.json. Do not edit manually.

/**
 * Configuration contract for the Assessable trait: which result states the source of truth writes as items rather than only as counts.
 */
export interface AssessableTraitParameters {
  /**
   * The result states the source of truth writes as items. Current capture evidence writes violations
   * and needs-review items; historical counts alone never become invented findings. Artifact indices
   * declare measured results separately from their absence.
   *
   *
   * @minItems 1
   */
  recordedStates: [
    (
      | 'violation'
      | 'passed'
      | 'needs_review'
      | 'not_applicable'
      | 'not_measured'
      | 'measured'
      | 'measured_zero'
      | 'unknown'
    ),
    ...(
      | 'violation'
      | 'passed'
      | 'needs_review'
      | 'not_applicable'
      | 'not_measured'
      | 'measured'
      | 'measured_zero'
      | 'unknown'
    )[]
  ];
}
