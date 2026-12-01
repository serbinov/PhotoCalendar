import type { CheckoutRequest, CheckoutResult, Entitlement } from '@/types';
import type { PaymentProvider } from './paymentProvider';
import { grantEntitlement } from './entitlement';
import { flags } from '@/lib/flags';

/**
 * Development/test provider. Grants an entitlement immediately without money.
 * Real providers (YooKassa / CloudPayments / Robokassa) must create the payment
 * on a server and confirm it through a signed webhook.
 */
export class MockPaymentProvider implements PaymentProvider {
  readonly id = 'mock';
  readonly displayName = 'Test payment';

  async createCheckout(request: CheckoutRequest): Promise<CheckoutResult> {
    if (!flags.paymentsEnabled) {
      return { status: 'unavailable', message: 'payments-disabled' };
    }
    const now = Math.floor(Date.now() / 1000);
    const entitlement: Entitlement = {
      orderId: `mock_${Date.now().toString(36)}`,
      sku: request.sku,
      issuedAt: now,
      expiresAt: now + 60 * 60 * 24 * 365,
    };
    grantEntitlement(entitlement, request.sku);
    return { status: 'mock', entitlement };
  }
}

export const mockPaymentProvider = new MockPaymentProvider();
