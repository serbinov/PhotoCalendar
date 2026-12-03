import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import localFont from 'next/font/local';
import { THEME_INIT_SCRIPT, THEME_COLORS } from '@/lib/theme';
import { I18nProvider } from '@/components/ui/I18nProvider';
import { ThemeProvider } from '@/components/ui/ThemeProvider';
import { AppShell } from '@/components/ui/AppShell';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import './globals.css';

const nunito = localFont({
  src: './fonts/nunito-var.ttf',
  weight: '200 1000',
  display: 'swap',
  variable: '--font-nunito',
  fallback: ['Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'],
});

export const metadata: Metadata = {
  title: 'PhotoCalendar Studio',
  description:
    'Personal photo calendars: visual editor, auto composition and print PDF export. All photos stay on your device.',
  applicationName: 'PhotoCalendar Studio',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: THEME_COLORS.light,
  colorScheme: 'light dark',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru" suppressHydrationWarning className={nunito.variable}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <ThemeProvider>
          <I18nProvider>
            <ErrorBoundary>
              <AppShell>{children}</AppShell>
            </ErrorBoundary>
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
