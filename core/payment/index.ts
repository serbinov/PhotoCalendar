import type { CheckoutRequest, CheckoutResult } from '@/types';
import { flags } from '@/lib/flags';
import { mockPaymentProvider } from './mockProvider';
import type { PaymentProvider } from './paymentProvider';

/** SKU unlocked by the paid export. */
export const EXPORT_SKU = 'export-hires';

let provider: PaymentProvider = mockPaymentProvider;

export function setPaymentProvider(next: PaymentProvider): void {
  provider = next;
}

export function getPaymentProvider(): PaymentProvider {
  return provider;
}

export async function createCheckout(projectId: string, sku = EXPORT_SKU): Promise<CheckoutResult> {
  if (!flags.paymentsEnabled) {
    return { status: 'unavailable', message: 'payments-disabled' };
  }
  const request: CheckoutRequest = { projectId, sku };
  return provider.createCheckout(request);
}
