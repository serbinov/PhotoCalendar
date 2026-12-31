'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { Menu, X } from 'lucide-react';
import { useT } from '@/components/ui/I18nProvider';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { LocaleSwitcher } from '@/components/ui/LocaleSwitcher';
import { cn } from '@/lib/utils';

const NAV = [
  { href: '/', key: 'nav.home' },
  { href: '/gallery', key: 'nav.gallery' },
  { href: '/projects', key: 'nav.projects' },
  { href: '/account', key: 'nav.account' },
] as const;

function isActive(pathname: string | null, href: string): boolean {
  return (pathname ?? '').replace(/\/+$/, '') === href.replace(/\/+$/, '');
}

export function AppShell({ children }: { children: ReactNode }) {
  const { t } = useT();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const onGallery = isActive(pathname, '/gallery');
  const onHome = isActive(pathname, '/');
  const wrap = onGallery ? 'pcs-wrap pcs-wrap--wide' : 'pcs-wrap';

  return (
    <div className="flex min-h-screen flex-col">
      <header className="pcs-no-print sticky top-0 z-40">
        <div className="border-b border-[var(--border)] bg-[var(--bg)]">
          <div className={cn(wrap, 'flex h-16 items-center justify-between gap-3')}>
            <Link prefetch={false} href="/" className="flex min-h-11 min-w-0 items-center">
              <span className="pcs-display block min-w-0 truncate text-[1.125rem] leading-tight tracking-[-0.02em] sm:text-[1.25rem]">
                {t('app.name')}
              </span>
            </Link>
            <nav
              className="hidden items-center gap-5 md:flex lg:gap-8"
              aria-label={t('nav.mainMenu')}
            >
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  aria-current={isActive(pathname, item.href) ? 'page' : undefined}
                  className={cn(
                    'relative py-5 text-sm font-semibold text-[var(--muted)] transition-colors hover:text-[var(--text)]',
                    isActive(pathname, item.href) &&
                      'text-[var(--text)] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-[var(--primary)]',
                  )}
                >
                  {t(item.key)}
                </Link>
              ))}
            </nav>
            <div className="flex shrink-0 items-center gap-2">
              <LocaleSwitcher />
              <div className="hidden md:block">
                <ThemeToggle />
              </div>
              <div className="md:hidden">
                <button
                  type="button"
                  className="pcs-btn pcs-btn--round"
                  aria-label={menuOpen ? t('nav.closeMenu') : t('nav.openMenu')}
                  aria-expanded={menuOpen}
                  aria-controls="pcs-mobile-nav"
                  onClick={() => setMenuOpen((value) => !value)}
                >
                  {menuOpen ? <X size={18} /> : <Menu size={18} />}
                </button>
              </div>
            </div>
          </div>
        </div>
        {menuOpen ? (
          <div
            id="pcs-mobile-nav"
            className="border-b border-[var(--border)] bg-[var(--bg)] md:hidden"
          >
            <nav className={cn(wrap, 'flex flex-col py-3')} aria-label={t('nav.mobileMenu')}>
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  onClick={() => setMenuOpen(false)}
                  aria-current={isActive(pathname, item.href) ? 'page' : undefined}
                  className={cn(
                    'flex min-h-14 items-center border-b border-[var(--hairline)] text-lg font-medium text-[var(--text)]',
                    isActive(pathname, item.href) && 'text-[var(--primary)]',
                  )}
                >
                  {t(item.key)}
                </Link>
              ))}
              <div className="flex min-h-14 items-center justify-between text-lg font-medium">
                <span aria-hidden="true">{t('theme.label')}</span>
                <ThemeToggle />
              </div>
            </nav>
          </div>
        ) : null}
      </header>
      <main className="flex-1">{children}</main>
      <footer
        className={cn(
          'pcs-no-print border-t border-[var(--border)] bg-[var(--surface-2)] py-8 lg:py-12',
          !onHome && 'mt-20',
        )}
      >
        <div
          className={cn(wrap, 'flex flex-col gap-5 md:flex-row md:items-center md:justify-between')}
        >
          <div className="max-w-md">
            <span className="pcs-display text-[1.25rem] leading-none">{t('app.name')}</span>
            <p className="mt-2 text-sm text-[var(--muted)]">{t('app.tagline')}</p>
          </div>
          <nav
            aria-label={t('nav.footer')}
            className="grid grid-cols-2 gap-x-6 text-sm font-semibold sm:flex sm:flex-wrap"
          >
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                className="pcs-text-link inline-flex min-h-11 items-center text-[var(--muted)] hover:text-[var(--text)]"
              >
                {t(item.key)}
              </Link>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}
