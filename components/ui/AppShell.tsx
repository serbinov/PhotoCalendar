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

  return (
    <div className="flex min-h-screen flex-col">
      <header className="pcs-no-print sticky top-0 z-40">
        <div className="border-b border-[var(--border)] bg-[var(--surface)]">
          <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-4 px-4">
            <Link prefetch={false} href="/" className="flex min-h-11 items-center gap-2.5">
              <span className="text-base font-extrabold tracking-tight">{t('app.name')}</span>
            </Link>
            <nav className="ml-3 hidden items-center gap-1 lg:flex" aria-label={t('nav.mainMenu')}>
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  aria-current={isActive(pathname, item.href) ? 'page' : undefined}
                  className={cn(
                    'rounded-full px-3.5 py-1.5 text-sm font-semibold text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--text)]',
                    isActive(pathname, item.href) && 'bg-[var(--surface-2)] text-[var(--primary)]',
                  )}
                >
                  {t(item.key)}
                </Link>
              ))}
            </nav>
            <div className="ml-auto flex items-center gap-1">
              <LocaleSwitcher />
              <ThemeToggle />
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
            className="border-b border-[var(--border)] bg-[var(--surface)] shadow-lg lg:hidden"
          >
            <nav
              className="mx-auto flex w-full max-w-6xl flex-col gap-1 px-4 py-3"
              aria-label={t('nav.mobileMenu')}
            >
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  onClick={() => setMenuOpen(false)}
                  aria-current={isActive(pathname, item.href) ? 'page' : undefined}
                  className={cn(
                    'rounded-xl px-3 py-2.5 text-base font-semibold text-[var(--text)] transition-colors hover:bg-[var(--surface-2)]',
                    isActive(pathname, item.href) && 'bg-[var(--surface-2)] text-[var(--primary)]',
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
                  className="pcs-btn pcs-btn--primary mt-2 w-full justify-center"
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
      <footer className="mt-8 border-t border-[var(--border)] bg-[var(--surface)] px-4 py-8">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-2 text-center text-xs text-[var(--muted)]">
          <span className="font-semibold text-[var(--text)]">{t('app.name')}</span>
          <span>{t('app.tagline')}</span>
        </div>
      </footer>
    </div>
  );
}
