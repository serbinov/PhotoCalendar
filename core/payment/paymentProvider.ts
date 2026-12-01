import type { CheckoutRequest, CheckoutResult, Entitlement } from '@/types';

export interface PaymentProvider {
  readonly id: string;
  readonly displayName: string;
  createCheckout(request: CheckoutRequest): Promise<CheckoutResult>;
  /** Optional polling for asynchronous providers. */
  getEntitlement?(orderId: string): Promise<Entitlement | null>;
}

export class PaymentDisabledError extends Error {
  constructor() {
    super('payments-disabled');
    this.name = 'PaymentDisabledError';
  }
}
