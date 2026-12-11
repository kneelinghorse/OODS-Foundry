// Auto-generated from traits/assessable.parameters.schema.json. Do not edit manually.

/**
 * Configuration contract for the Assessable trait: which result states the object's records carry.
 */
export interface AssessableTraitParameters {
  /**
   * The result states this object's records carry: violation, passed, needs_review, not_applicable,
   * not_measured, measured, measured_zero or unknown. A Finding, for example, records only violation and
   * needs_review. OODS Foundry keeps the list as declared and does not check records against it.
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
