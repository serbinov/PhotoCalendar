import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { THEME_INIT_SCRIPT, THEME_COLORS } from '@/lib/theme';
import { I18nProvider } from '@/components/ui/I18nProvider';
import { ThemeProvider } from '@/components/ui/ThemeProvider';
import { AppShell } from '@/components/ui/AppShell';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import './globals.css';

export const metadata: Metadata = {
  title: 'PhotoCalendar Studio',
  description: 'Personal photo calendars: visual editor, auto composition and print PDF export. All photos stay on your device.',
  applicationName: 'PhotoCalendar Studio',
};

export const viewport: Viewport = {
  themeColor: THEME_COLORS.light,
  colorScheme: 'light dark',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang='ru' suppressHydrationWarning>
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