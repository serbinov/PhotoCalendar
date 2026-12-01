'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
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
        <header className="pcs-no-print sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--surface)]/90 backdrop-blur">
          <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-4 px-4">
            <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
              <span
                aria-hidden
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-sm font-bold text-white"
                style={{ background: 'linear-gradient(135deg, var(--primary), var(--accent))' }}
              >
                27
              </span>
              {t('app.name')}
            </Link>
            <nav className="ml-2 hidden items-center gap-1 sm:flex" aria-label="Primary">
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-sm text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]',
                    pathname === item.href && 'bg-[var(--surface-2)] text-[var(--text)]',
                  )}
                >
                  {t(item.key)}
                </Link>
              ))}
            </nav>
            <div className="ml-auto flex items-center gap-1">
              <LocaleSwitcher />
              <ThemeToggle />
            </div>
          </div>
        </header>
      ) : null}
      <main className="flex-1">{children}</main>
      {!isEditor ? (
        <footer className="border-t border-[var(--border)] px-4 py-6 text-center text-xs text-[var(--muted)]">
          {t('app.tagline')}
        </footer>
      ) : null}
    </div>
  );
}
