'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { ArrowRight, Menu, X } from 'lucide-react';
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
  const wrap = onGallery ? 'pcs-wrap pcs-wrap--wide' : 'pcs-wrap';

  return (
    <div className="flex min-h-screen flex-col">
      <header className="pcs-no-print sticky top-0 z-40">
        <div className="border-b border-[var(--hairline)] bg-[var(--bg)]">
          <div className={cn(wrap, 'flex h-16 items-center gap-3')}>
            <Link prefetch={false} href="/" className="flex min-h-11 min-w-0 items-center gap-2.5">
              <span
                aria-hidden="true"
                className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-[var(--text)] text-[13px] font-bold text-[var(--bg)]"
              >
                27
              </span>
              <span className="pcs-display block min-w-0 truncate text-[1.0625rem] leading-none tracking-[-0.02em] sm:text-[1.25rem]">
                {t('app.name')}
              </span>
            </Link>
            <nav className="ml-6 hidden items-center gap-6 lg:flex" aria-label={t('nav.mainMenu')}>
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  aria-current={isActive(pathname, item.href) ? 'page' : undefined}
                  className={cn(
                    'relative py-5 text-[0.9375rem] font-medium text-[var(--muted)] transition-colors hover:text-[var(--text)]',
                    isActive(pathname, item.href) &&
                      'text-[var(--text)] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-[var(--text)]',
                  )}
                >
                  {t(item.key)}
                </Link>
              ))}
            </nav>
            <div className="ml-auto flex shrink-0 items-center gap-1">
              <LocaleSwitcher />
              <ThemeToggle />
              {onGallery ? null : (
                <span className="ml-2 hidden sm:block">
                  <Link
                    prefetch={false}
                    href="/gallery"
                    className="pcs-btn pcs-btn--primary pcs-btn--pill"
                  >
                    {t('landing.start')}
                  </Link>
                </span>
              )}
              <div className="lg:hidden">
                <button
                  type="button"
                  className="pcs-btn pcs-btn--ghost pcs-btn--icon"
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
            className="border-b border-[var(--hairline)] bg-[var(--bg)] lg:hidden"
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
              {onGallery ? null : (
                <Link
                  prefetch={false}
                  href="/gallery"
                  onClick={() => setMenuOpen(false)}
                  className="pcs-btn pcs-btn--primary pcs-btn--pill mt-4 w-full justify-center"
                >
                  {t('landing.start')}
                  <ArrowRight size={15} />
                </Link>
              )}
            </nav>
          </div>
        ) : null}
      </header>
      <main className="flex-1">{children}</main>
      <footer className="pcs-no-print mt-16 border-t border-[var(--hairline)] py-10">
        <div
          className={cn(wrap, 'flex flex-col gap-6 md:flex-row md:items-end md:justify-between')}
        >
          <div className="max-w-md">
            <span className="pcs-display text-[1.25rem] leading-none">{t('app.name')}</span>
            <p className="mt-2 text-sm text-[var(--muted)]">{t('app.tagline')}</p>
          </div>
          <nav aria-label={t('nav.footer')} className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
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
