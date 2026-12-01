export type OrderStatus =
  | 'draft'
  | 'pending_payment'
  | 'paid'
  | 'fulfilled'
  | 'cancelled'
  | 'refunded';

export interface OrderItem {
  sku: string;
  title: string;
  quantity: number;
  unitPriceCents: number;
}

export interface Order {
  id: string;
  userId: string;
  status: OrderStatus;
  items: OrderItem[];
  totalCents: number;
  currency: 'RUB';
  provider?: string;
  providerRef?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Entitlement {
  orderId: string;
  sku: string;
  /** Unix seconds. */
  expiresAt?: number;
  issuedAt: number;
}

export interface CheckoutRequest {
  projectId: string;
  sku: string;
}

export interface CheckoutResult {
  status: 'mock' | 'redirect' | 'unavailable';
  redirectUrl?: string;
  entitlement?: Entitlement;
  message?: string;
}
