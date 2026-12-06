import { createHmac } from 'node:crypto';
import { env } from '../../config/env.js';
import { HttpError } from '../../utils/httpError.js';
import { safeEqual } from '../../utils/tokens.js';

export interface InitializeInput {
  email: string;
  amountKobo: number;
  reference: string;
  callbackUrl: string;
  metadata?: Record<string, unknown>;
}

export interface InitializeResult {
  authorizationUrl: string;
  accessCode: string;
  reference: string;
}

export interface VerifyResult {
  reference: string;
  status: string; // 'success' | 'failed' | 'abandoned' | 'ongoing' | ...
  amountKobo: number;
  currency: string;
  paidAt: Date | null;
  channel: string | null;
  gatewayResponse: string | null;
  raw: unknown;
}

export interface PaymentGateway {
  initialize(input: InitializeInput): Promise<InitializeResult>;
  verify(reference: string): Promise<VerifyResult>;
}

const notConfigured = () =>
  new HttpError(503, 'PAYMENTS_NOT_CONFIGURED', 'Online payment is not configured yet. Please contact support.');

/** Talks to the real Paystack API. Only ever called from the server with the secret key. */
export class PaystackGateway implements PaymentGateway {
  constructor(private secretKey: string, private baseUrl: string) {}

  private async call<T>(path: string, init?: RequestInit): Promise<T> {
    if (!this.secretKey) throw notConfigured();
    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${this.secretKey}`, 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json().catch(() => null)) as { status?: boolean; message?: string; data?: T } | null;
    if (!res.ok || !json?.status || !json.data) {
      throw new HttpError(502, 'PAYMENT_GATEWAY', json?.message ?? 'Payment provider error. Please try again.');
    }
    return json.data;
  }

  async initialize(input: InitializeInput): Promise<InitializeResult> {
    const data = await this.call<{ authorization_url: string; access_code: string; reference: string }>(
      '/transaction/initialize',
      {
        method: 'POST',
        body: JSON.stringify({
          email: input.email,
          amount: input.amountKobo,
          currency: 'NGN',
          reference: input.reference,
          callback_url: input.callbackUrl,
          metadata: input.metadata,
        }),
      },
    );
    return { authorizationUrl: data.authorization_url, accessCode: data.access_code, reference: data.reference };
  }

  async verify(reference: string): Promise<VerifyResult> {
    const data = await this.call<{
      reference: string;
      status: string;
      amount: number;
      currency: string;
      paid_at: string | null;
      channel: string | null;
      gateway_response: string | null;
    }>(`/transaction/verify/${encodeURIComponent(reference)}`);
    return {
      reference: data.reference,
      status: data.status,
      amountKobo: data.amount,
      currency: data.currency,
      paidAt: data.paid_at ? new Date(data.paid_at) : null,
      channel: data.channel,
      gatewayResponse: data.gateway_response,
      raw: data,
    };
  }
}

let gateway: PaymentGateway = new PaystackGateway(env.PAYSTACK_SECRET_KEY, env.PAYSTACK_BASE_URL);
export const getGateway = () => gateway;
/** Test hook only — lets integration tests substitute a fake Paystack API. */
export const setGateway = (g: PaymentGateway) => {
  gateway = g;
};

/** Paystack signs webhook bodies with HMAC-SHA512 using the secret key. */
export function verifyWebhookSignature(rawBody: Buffer, signature: string | undefined, secret = env.PAYSTACK_SECRET_KEY): boolean {
  if (!secret || !signature) return false;
  const expected = createHmac('sha512', secret).update(rawBody).digest('hex');
  return safeEqual(expected, signature);
}
