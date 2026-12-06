import { describe, expect, it } from 'vitest';
import type { Coupon } from '@prisma/client';
import { deliveryFeeFor, evaluateCoupon } from '../src/modules/checkout/pricing.js';
import { verifyWebhookSignature } from '../src/services/paystack/paystack.js';
import { createHmac } from 'node:crypto';

const coupon = (over: Partial<Coupon>): Coupon => ({
  id: 'c', code: 'X', description: null, type: 'PERCENT', value: 10, minSubtotalKobo: 0, maxDiscountKobo: null, startsAt: null, endsAt: null,
  usageLimit: null, perUserLimit: null, firstOrderOnly: false, requiresAccount: false, isActive: true, timesUsed: 0,
  createdAt: new Date(), updatedAt: new Date(), ...over,
});
// evaluateCoupon only touches the db for per-user / first-order rules.
const db = {} as never;

describe('pricing rules', () => {
  it('calculates percent, capped percent, fixed and free-delivery discounts', async () => {
    expect(await evaluateCoupon(db, coupon({ value: 10 }), { subtotalKobo: 1_000_000, deliveryFeeKobo: 0 })).toMatchObject({ ok: true, discountKobo: 100_000 });
    expect(await evaluateCoupon(db, coupon({ value: 50, maxDiscountKobo: 200_000 }), { subtotalKobo: 1_000_000, deliveryFeeKobo: 0 })).toMatchObject({ discountKobo: 200_000 });
    expect(await evaluateCoupon(db, coupon({ type: 'FIXED', value: 5_000_000 }), { subtotalKobo: 1_000_000, deliveryFeeKobo: 0 })).toMatchObject({ discountKobo: 1_000_000 });
    expect(await evaluateCoupon(db, coupon({ type: 'FREE_DELIVERY', value: 0 }), { subtotalKobo: 1_000_000, deliveryFeeKobo: 150_000 })).toMatchObject({ discountKobo: 150_000, freeDelivery: true });
  });

  it('rejects inactive, expired, exhausted, below-minimum and account-only coupons', async () => {
    const ctx = { subtotalKobo: 100_000, deliveryFeeKobo: 0 };
    expect((await evaluateCoupon(db, coupon({ isActive: false }), ctx)).ok).toBe(false);
    expect((await evaluateCoupon(db, coupon({ endsAt: new Date(Date.now() - 1) }), ctx)).ok).toBe(false);
    expect((await evaluateCoupon(db, coupon({ startsAt: new Date(Date.now() + 60_000) }), ctx)).ok).toBe(false);
    expect((await evaluateCoupon(db, coupon({ usageLimit: 5, timesUsed: 5 }), ctx)).ok).toBe(false);
    expect((await evaluateCoupon(db, coupon({ minSubtotalKobo: 500_000 }), ctx)).ok).toBe(false);
    expect((await evaluateCoupon(db, coupon({ requiresAccount: true }), ctx)).ok).toBe(false);
  });

  it('calculates delivery fees with free-above thresholds', () => {
    expect(deliveryFeeFor({ feeKobo: 150_000, freeAboveKobo: 2_500_000 }, 1_000_000)).toBe(150_000);
    expect(deliveryFeeFor({ feeKobo: 150_000, freeAboveKobo: 2_500_000 }, 2_500_000)).toBe(0);
    expect(deliveryFeeFor({ feeKobo: 150_000, freeAboveKobo: null }, 9_000_000)).toBe(150_000);
    expect(deliveryFeeFor(null, 100)).toBe(0);
  });

  it('verifies Paystack webhook HMAC-SHA512 signatures', () => {
    const body = Buffer.from('{"event":"charge.success"}');
    const sig = createHmac('sha512', 'secret').update(body).digest('hex');
    expect(verifyWebhookSignature(body, sig, 'secret')).toBe(true);
    expect(verifyWebhookSignature(body, sig, 'other')).toBe(false);
    expect(verifyWebhookSignature(body, undefined, 'secret')).toBe(false);
    expect(verifyWebhookSignature(body, sig, '')).toBe(false);
  });
});
