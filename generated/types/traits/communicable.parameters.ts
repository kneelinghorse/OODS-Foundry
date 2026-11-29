// Auto-generated from traits/communicable.parameters.schema.json. Do not edit manually.

/**
 * Configures messaging channels and conversation support for the Communicable trait (R20.1/R20.6).
 */
export interface CommunicableTraitParameters {
  /**
   * The types of channels your product offers for messages. OODS Foundry keeps the setting.
   *
   * @minItems 1
   */
  channelTypes?: [string, ...string[]];
  /**
   * Whether your product groups messages into conversations. OODS Foundry keeps the setting.
   */
  supportConversations?: boolean;
}
