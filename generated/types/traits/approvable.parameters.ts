// Auto-generated from traits/approvable.parameters.schema.json. Do not edit manually.

export type LevelName = string;

/**
 * Configuration contract for the Approvable trait: the thing's rule for which change needs which level of yes, from how many and from whom, and the outcomes it can hold. Every level the rule names is checked against levels when the object is validated.
 */
export interface ApprovableTraitParameters {
  /**
   * The levels of yes the product declares, least deliberate first, each named for the kind of yes asked for. Every
   * level the rule
   * names is one of these, and the approvals of this thing are asked at these levels (Decision's `levels`).
   *
   *
   * @minItems 1
   */
  levels: [LevelName, ...LevelName[]];
  /**
   * What each level is, keyed by its name: who may give it, what it permits, what must be in front of the person,
   * what a wrong one costs, how deliberate the act is, and when it lapses. Each key is a declared level. A product
   * declares its own, beside its own levels; the four example levels' definitions are in this trait's metadata.
   *
   */
  levelDefinitions?: {
    [k: string]: LevelDefinition;
  };
  /**
   * Which change needs which level: each key is a change (a lifecycle state the thing moves to, such as published,
   * or a named action, such as resend), each value a declared level. Under this rule your product requires no approval for an unlisted change.
   *
   */
  requiredLevels?: {
    [k: string]: LevelName;
  };
  /**
   * How many eligible approvers your product requires at each named level. The map starts empty.
   * For a level with no count, the rule calls for one eligible approver. Your product checks and counts the answers.
   *
   */
  approvalsNeeded?: {
    [k: string]: number;
  };
  /**
   * Whether your product permits the asker to give the yes. The default is false. Your product checks who answered.
   */
  askerMayAnswer?: boolean;
  /**
   * The levels for which your product accepts an agent’s yes. The default list is empty. Your product checks who answered.
   */
  agentLevels?: LevelName[];
  /**
   * Whether your product marks an earlier yes out of date when the thing changes. OODS Foundry keeps the setting.
   */
  lapsesOnChange?: boolean;
  /**
   * The changes a standing yes, given in advance under a grant, may allow without a person being asked at the time.
   * Each is a change `requiredLevels` names; where the rule declares two or more levels, none needs the last, most
   * deliberate one, which is always asked. Empty by default, so every change the rule names is asked each time. The product checks a standing yes
   * against its grant's terms; OODS Foundry keeps the setting and shows the outcome.
   *
   */
  inAdvance?: string[];
  /**
   * The outcomes `approval_state` can hold, as the product works them out: not required, waiting, approved,
   * declined, out of date by default. Not required means the rule asks for no approval for this change.
   * Not needed is the ending of a particular Approval that is no longer needed. A rule that opens changes in advance may add allowed in advance
   * (`allowed_in_advance`): the change needed a yes, and a grant's standing yes gave it, with no one asked this time.
   *
   *
   * @minItems 1
   */
  outcomes: [string, ...string[]];
}
/**
 * What one level is, in six short texts.
 */
export interface LevelDefinition {
  /**
   * Who may give it.
   */
  who: string;
  /**
   * What it permits.
   */
  permits: string;
  /**
   * What must be in front of the person.
   */
  shown: string;
  /**
   * What a wrong one costs.
   */
  cost: string;
  /**
   * How deliberate the act is.
   */
  act: string;
  /**
   * When it lapses.
   */
  lapses: string;
}
