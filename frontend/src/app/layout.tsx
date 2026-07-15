import type { Metadata } from 'next';
import { Manrope, JetBrains_Mono, Noto_Serif_SC } from 'next/font/google';
import '../styles/globals.css';
import { Header } from '@/components/Header';
import { QueryProvider } from '@/lib/query-client';
import GlobalSyncIndicator from '@/components/GlobalSyncIndicator';
import { ThemeProvider } from '@/lib/theme-context';

const manrope = Manrope({
  subsets: ['latin'],
  weight: ['500', '700', '800'],
  variable: '--font-display',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '700'],
  variable: '--font-mono',
  display: 'swap',
});

const notoSerifSC = Noto_Serif_SC({
  subsets: ['latin'],
  weight: ['700'],
  variable: '--font-cjk',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'GaoPulse',
  description: 'Collaborative project management service for GitHub/GitCode repositories',
};

/**
 * Anti-flicker inline script.
 *
 * Runs synchronously in <head> before any React hydration or first paint, so
 * the correct data-theme value is on <html> immediately. Without this, the
 * page would briefly render with the wrong theme before React mounts.
 */
const themeScript = `(function() {
  try {
    var stored = localStorage.getItem('gaopulse-theme');
    var theme;
    if (stored === 'light' || stored === 'dark') {
      theme = stored;
    } else {
      theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    document.documentElement.setAttribute('data-theme', theme);
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'light');
  }
})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${manrope.variable} ${jetbrainsMono.variable} ${notoSerifSC.variable}`}
      suppressHydrationWarning
    >
      <head>
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className={manrope.className}>
        <QueryProvider>
          <ThemeProvider>
            <GlobalSyncIndicator />
            <Header />
            {children}
          </ThemeProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
