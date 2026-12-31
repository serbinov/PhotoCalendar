'use client';

import { useT } from '@/components/ui/I18nProvider';
import { PageHero } from '@/components/ui/PageHero';
import { LANDING_PHOTOS } from '@/lib/landingPhotos';
import { flags } from '@/lib/flags';
import { listEntitlements } from '@/core/payment/entitlement';

export function AccountPage() {
  const { t, locale } = useT();
  const entitlements = typeof window !== 'undefined' ? listEntitlements() : [];
  const dateFormat = new Intl.DateTimeFormat(locale === 'ru' ? 'ru-RU' : 'en-US', {
    dateStyle: 'medium',
  });

  return (
    <div>
      <PageHero
        title={t('account.title')}
        subtitle={t('account.onlyForOrders')}
        photo={LANDING_PHOTOS.desk115}
      />

      <div className="pcs-wrap py-12 lg:py-16">
        <div className="grid items-start gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            {flags.paymentsEnabled ? (
              <section className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 lg:p-8">
                <h2 className="pcs-display pcs-h3">{t('account.signInSection')}</h2>
                <p className="mt-2 text-[var(--muted)]">{t('account.signIn')}</p>
                <button
                  type="button"
                  className="pcs-btn pcs-btn--secondary pcs-btn--pill mt-5"
                  disabled
                >
                  {t('account.signIn')}
                </button>
              </section>
            ) : (
              <section className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 lg:p-8">
                <h2 className="pcs-display pcs-h3">{t('payment.disabled')}</h2>
                <p className="mt-2 text-[var(--muted)]">{t('account.paymentsOffHint')}</p>
              </section>
            )}
          </div>

          {flags.paymentsEnabled || entitlements.length > 0 ? (
            <section className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface-2)] p-6 lg:col-span-5 lg:p-8">
              <h2 className="pcs-display pcs-h3">{t('account.orderHistory')}</h2>
              {entitlements.length === 0 ? (
                <p className="mt-2 text-[var(--muted)]">{t('account.noOrders')}</p>
              ) : (
                <ul className="mt-4 space-y-2 text-sm">
                  {entitlements.map((item) => (
                    <li
                      key={item.orderId}
                      className="flex justify-between rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
                    >
                      <span>{item.sku}</span>
                      <span className="tabular-nums text-[var(--muted)]">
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
    </div>
  );
}
