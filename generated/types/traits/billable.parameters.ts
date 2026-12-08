// Auto-generated from traits/billable.parameters.schema.json. Do not edit manually.

/**
 * Configures recurring billing defaults for composed objects.
 */
export interface BillableTraitParameters {
  /**
   * ISO 4217 currency code used when a value is not explicitly provided.
   */
  defaultCurrency?: string;
  /**
   * Allowed billing interval values that downstream objects may select.
   *
   * @minItems 1
   */
  billingIntervals?: [string, ...string[]];
  /**
   * Number of fractional units that constitute a single major currency unit (e.g., 100 for cents).
   */
  minorUnits?: number;
  /**
   * Whether your billing system charges at the start of the period (prepaid) or at the end (postpaid). OODS Foundry keeps the setting. A generated workflow store defaults the next payment to due now and pending when it restarts an active term.
   */
  paymentTiming?: 'prepaid' | 'postpaid';
  /**
   * Whether your billing system prorates mid-cycle plan changes and writes proration_amount. OODS Foundry keeps the setting. It computes no proration.
   */
  supportProration?: boolean;
  /**
   * How your billing system bills a mid-cycle change, using Stripe's proration_behavior values when supportProration is true. create_prorations creates prorated line items for the next invoice. always_invoice creates them and invoices immediately. none applies the change without a prorated line item or immediate adjustment. OODS Foundry keeps the setting.
   */
  prorationBehavior?: 'create_prorations' | 'always_invoice' | 'none';
  /**
   * The day of the month your product uses to anchor renewals. A value of 0 starts the period at subscription creation. Show what happens before applying an interval change. If it resets the billing anchor, the new period starts immediately, which can shift renewals and trigger proration. OODS Foundry keeps the setting.
   */
  cycleAnchorDay?: number;
}
