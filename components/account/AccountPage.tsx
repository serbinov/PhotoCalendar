'use client';

import { useT } from '@/components/ui/I18nProvider';
import { flags } from '@/lib/flags';
import { listEntitlements } from '@/core/payment/entitlement';

export function AccountPage() {
  const { t, locale } = useT();
  const entitlements = typeof window !== 'undefined' ? listEntitlements() : [];
  const dateFormat = new Intl.DateTimeFormat(locale === 'ru' ? 'ru-RU' : 'en-US', {
    dateStyle: 'medium',
  });

  return (
    <div className="pcs-wrap py-14 lg:py-20">
      <div className="max-w-2xl">
        <h1 className="pcs-display pcs-h2">{t('account.title')}</h1>
        <p className="pcs-lead mt-3 text-[var(--muted)]">{t('account.onlyForOrders')}</p>

        {flags.paymentsEnabled ? (
          <section className="mt-10 border-t border-[var(--hairline)] pt-6">
            <h2 className="pcs-display pcs-h3">{t('account.signInSection')}</h2>
            <p className="mt-2 text-[var(--muted)]">{t('account.signIn')}</p>
            <button
              type="button"
              className="pcs-btn pcs-btn--secondary pcs-btn--pill mt-4"
              disabled
            >
              {t('account.signIn')}
            </button>
          </section>
        ) : (
          <section className="mt-10 border-t border-[var(--hairline)] pt-6">
            <h2 className="pcs-display pcs-h3">{t('payment.disabled')}</h2>
            <p className="mt-2 text-[var(--muted)]">{t('account.paymentsOffHint')}</p>
          </section>
        )}

        {flags.paymentsEnabled || entitlements.length > 0 ? (
          <section className="mt-10 border-t border-[var(--hairline)] pt-6">
            <h2 className="pcs-display pcs-h3">{t('account.orderHistory')}</h2>
            {entitlements.length === 0 ? (
              <p className="mt-2 text-[var(--muted)]">{t('account.noOrders')}</p>
            ) : (
              <ul className="mt-2 space-y-1 text-sm">
                {entitlements.map((item) => (
                  <li key={item.orderId} className="flex justify-between">
                    <span>{item.sku}</span>
                    <span className="text-[var(--muted)]">
                      {dateFormat.format(new Date(item.issuedAt * 1000))}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : null}
      </div>
    </div>
  );
}
