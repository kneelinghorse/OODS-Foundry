// Auto-generated from traits/priceable.parameters.schema.json. Do not edit manually.

/**
 * Configuration contract for pricing, currency, and billing cadence metadata.
 */
export interface PriceableTraitParameters {
  /**
   * ISO currency codes permitted for pricing this entity.
   *
   * @minItems 1
   */
  supportedCurrencies: [string, ...string[]];
  /**
   * Currency preselected when authoring pricing information.
   * Generated forms do not use this parameter: they show each record's own currency.
   *
   */
  defaultCurrency?: string;
  /**
   * Supported strategies describing how the entity is monetized.
   *
   * @minItems 1
   */
  pricingModels: [string, ...string[]];
  /**
   * Allowed billing cadences when the pricing model is subscription based.
   */
  billingIntervals?: string[];
  /**
   * Indicates whether prices are tax inclusive or exclusive.
   */
  taxBehavior?: 'exclusive' | 'inclusive';
}
