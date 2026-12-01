'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { useT } from '@/components/ui/I18nProvider';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { LocaleSwitcher } from '@/components/ui/LocaleSwitcher';
import { cn } from '@/lib/utils';

const NAV = [
  { href: '/', key: 'nav.home' },
  { href: '/gallery', key: 'nav.gallery' },
  { href: '/events', key: 'nav.events' },
  { href: '/projects', key: 'nav.projects' },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { t } = useT();
  const pathname = usePathname();
  const isEditor = Boolean(pathname?.startsWith('/editor'));
  return (
    <div className="flex min-h-screen flex-col">
      {!isEditor ? (
        <header className="pcs-no-print sticky top-0 z-40">
          <div className="border-b border-[var(--border)] bg-[var(--surface)]">
            <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-4 px-4">
              <Link prefetch={false} href="/" className="flex items-center gap-2.5">
                <span
                  aria-hidden
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--primary)] text-sm font-black text-[var(--primary-contrast)]"
                >
                  27
                </span>
                <span className="hidden text-base font-extrabold tracking-tight sm:inline">
                  {t('app.name')}
                </span>
              </Link>
              <nav className="ml-3 hidden items-center gap-1 md:flex" aria-label="Primary">
                {NAV.map((item) => {
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      prefetch={false}
                      className={cn(
                        'rounded-full px-3.5 py-1.5 text-sm font-semibold text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)]',
                        active && 'bg-[var(--surface-2)] text-[var(--primary)]',
                      )}
                    >
                      {t(item.key)}
                    </Link>
                  );
                })}
              </nav>
              <div className="ml-auto flex items-center gap-1">
                <LocaleSwitcher />
                <ThemeToggle />
                <Link
                  prefetch={false}
                  href="/gallery"
                  className="pcs-btn pcs-btn--primary pcs-btn--pill ml-1 hidden text-sm sm:inline-flex"
                >
                  {t('landing.start')}
                  <ArrowRight size={15} />
                </Link>
              </div>
            </div>
          </div>
        </header>
      ) : null}
      <main className="flex-1">{children}</main>
      {!isEditor ? (
        <footer className="mt-8 border-t border-[var(--border)] bg-[var(--surface)] px-4 py-8">
          <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-2 text-center text-xs text-[var(--muted)]">
            <span className="font-semibold text-[var(--text)]">{t('app.name')}</span>
            <span>{t('app.tagline')}</span>
          </div>
        </footer>
      ) : null}
    </div>
  );
}
