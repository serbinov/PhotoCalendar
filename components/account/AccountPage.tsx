'use client';

import { useT } from '@/components/ui/I18nProvider';
import { flags } from '@/lib/flags';
import { listEntitlements } from '@/core/payment/entitlement';

export function AccountPage() {
  const { t } = useT();
  const entitlements = typeof window !== 'undefined' ? listEntitlements() : [];

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10">
      <h1 className="pcs-display text-3xl">{t('account.title')}</h1>
      <p className="mt-2 text-sm text-[var(--muted)]">{t('account.onlyForOrders')}</p>

      <section className="pcs-card mt-6 p-5">
        <h2 className="text-base font-semibold">{t('account.signInSection')}</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          {flags.paymentsEnabled ? t('account.signIn') : t('payment.disabled')}
        </p>
        <button type="button" className="pcs-btn mt-3" disabled>
          {t('account.signIn')}
        </button>
      </section>

      <section className="pcs-card mt-4 p-5">
        <h2 className="text-base font-semibold">{t('account.orderHistory')}</h2>
        {entitlements.length === 0 ? (
          <p className="mt-1 text-sm text-[var(--muted)]">{t('account.noOrders')}</p>
        ) : (
          <ul className="mt-2 space-y-1 text-sm">
            {entitlements.map((item) => (
              <li key={item.orderId} className="flex justify-between">
                <span>{item.sku}</span>
                <span className="text-[var(--muted)]">
                  {new Date(item.issuedAt * 1000).toLocaleDateString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
