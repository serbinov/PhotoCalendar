import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import localFont from 'next/font/local';
import { THEME_INIT_SCRIPT, THEME_COLORS } from '@/lib/theme';
import { I18nProvider } from '@/components/ui/I18nProvider';
import { ThemeProvider } from '@/components/ui/ThemeProvider';
import { AppShell } from '@/components/ui/AppShell';
import { HtmlLang } from '@/components/ui/HtmlLang';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import './globals.css';

const nunito = localFont({
  src: './fonts/nunito-var.woff2',
  weight: '200 1000',
  display: 'swap',
  variable: '--font-nunito',
  fallback: ['Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'],
  declarations: [{ prop: 'font-family', value: 'Nunito' }],
});

const emoji = localFont({
  src: './fonts/noto-emoji.woff2',
  preload: false,
  weight: '400',
  display: 'swap',
  variable: '--font-emoji',
  declarations: [{ prop: 'font-family', value: 'PCS Emoji' }],
});

const lora = localFont({
  src: './fonts/lora.woff2',
  preload: false,
  weight: '400 700',
  display: 'swap',
  variable: '--font-lora',
  declarations: [{ prop: 'font-family', value: 'PCS Lora' }],
});

const montserrat = localFont({
  src: './fonts/montserrat.woff2',
  preload: false,
  weight: '100 900',
  display: 'swap',
  variable: '--font-montserrat',
  declarations: [{ prop: 'font-family', value: 'PCS Montserrat' }],
});

const playfair = localFont({
  src: './fonts/playfair-display.woff2',
  preload: false,
  weight: '400 900',
  display: 'swap',
  variable: '--font-playfair',
  declarations: [{ prop: 'font-family', value: 'PCS Playfair' }],
});

const rubik = localFont({
  src: './fonts/rubik.woff2',
  preload: false,
  weight: '300 900',
  display: 'swap',
  variable: '--font-rubik',
  declarations: [{ prop: 'font-family', value: 'PCS Rubik' }],
});

const caveat = localFont({
  src: './fonts/caveat.woff2',
  preload: false,
  weight: '400 700',
  display: 'swap',
  variable: '--font-caveat',
  declarations: [{ prop: 'font-family', value: 'PCS Caveat' }],
});

export const metadata: Metadata = {
  title: 'PhotoCalendar Studio',
  manifest: '/manifest.webmanifest',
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
    <html
      lang="ru"
      suppressHydrationWarning
      className={`${nunito.variable} ${emoji.variable} ${lora.variable} ${montserrat.variable} ${playfair.variable} ${rubik.variable} ${caveat.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <ThemeProvider>
          <I18nProvider>
            <HtmlLang />
            <ErrorBoundary>
              <AppShell>{children}</AppShell>
            </ErrorBoundary>
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
