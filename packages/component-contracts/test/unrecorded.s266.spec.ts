/**
 * s266-m01 (next step 1968): what the shared formatters say when a record holds nothing. 0.26.0 supplied a word nobody
 * recorded: a payment with no status read "pending", one with no amount "No amount USD", a last event with no name
 * "Updated", and a history line that names no state took the state the record is in now.
 */
import { describe, expect, it } from 'vitest';
import { billingPaymentSummary, billingSummary, formatBillingAmount, formatPriceAmount, recordCollectionEvents, traitEventRows } from '../src/index.js';

describe('a payment nobody recorded in full', () => {
  it('says its status is not recorded, and names only a currency the record holds', () => {
    expect(billingPaymentSummary({})).toBe('No amount · status not recorded');
    expect(billingPaymentSummary({ currency: 'eur' })).toBe('No amount EUR · status not recorded');
    expect(billingPaymentSummary({ amount: 1900, currency: 'eur' })).toBe('€19.00 EUR · status not recorded');
    expect(billingPaymentSummary({ amount: 1900, currency: '', paymentStatus: 'past_due' })).toBe('No currency · past due');
  });

  it('reads as it did where the record holds all of it, and where a caller names no currency', () => {
    expect(billingPaymentSummary({ amount: 1999, currency: 'usd', paymentStatus: 'succeeded' })).toBe('$19.99 USD · succeeded');
    expect(billingPaymentSummary({ amount: 1999, paymentStatus: 'pending' })).toBe('$19.99 USD · pending');
    expect(formatBillingAmount(1999)).toBe('$19.99');
    expect(formatPriceAmount(1999, undefined)).toBe('$19.99');
  });

  it('an empty currency is one nobody recorded, not dollars and not an error; a wrong one is still an error', () => {
    for (const currency of ['', '  ']) {
      expect(formatBillingAmount(1999, currency)).toBe('No currency');
      expect(formatPriceAmount(1999, currency)).toBe('No currency');
    }
    expect(billingSummary(undefined, '', 100, '')).toBe('No amount · No interval');
    expect(formatBillingAmount(1999, 'dollars')).toBe('Invalid currency');
  });

  it('a timeline\'s payment with a date and no amount says no amount', () => {
    const events = recordCollectionEvents({ last_payment_at: '2026-10-01' }, { payments: [{ field: 'last_payment_at', title: 'Last payment' }] });
    expect(events.map(event => [event.title, event.description])).toEqual([['Last payment', 'No amount · No interval']]);
    const paid = recordCollectionEvents({ last_payment_at: '2026-10-01', amount: 4900, currency: 'eur', billing_interval: 'monthly' }, { payments: [{ field: 'last_payment_at', title: 'Last payment' }] });
    expect(paid.map(event => event.description)).toEqual(['€49.00 · monthly']);
  });
});

describe('a history nobody recorded in full', () => {
  it('a dated last event with no name is the last event, not an update', () => {
    for (const last_event of [undefined, null, '']) expect(recordCollectionEvents({ last_event, last_event_at: '2026-10-05' }).map(event => event.title)).toEqual(['Last event']);
    expect(recordCollectionEvents({ last_event: 'plan_renamed', last_event_at: '2026-10-05' }).map(event => event.title)).toEqual(['Plan Renamed']);
  });

  it('a line that names no state says so, never the state the record is in now', () => {
    const rows = traitEventRows('transition', { status: 'active', history: [
      { reason: 'Told by phone', at: '2026-10-01' },
      { title: 'Reason added later', at: '2026-10-02' },
      { title: 'Paused', from: 'active', to: 'paused', at: '2026-10-03' },
      { to: 'active', at: '2026-10-04' },
    ] });
    expect(rows.map(row => row.title).sort()).toEqual(['Active', 'Paused · Active → Paused', 'Reason added later', 'State changed']);
  });
});
