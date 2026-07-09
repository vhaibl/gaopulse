import type { Metadata } from 'next';
import { Manrope, JetBrains_Mono, Noto_Serif_SC } from 'next/font/google';
import '../styles/globals.css';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { QueryProvider } from '@/lib/query-client';
import GlobalSyncIndicator from '@/components/GlobalSyncIndicator';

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

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      data-theme="light"
      className={`${manrope.variable} ${jetbrainsMono.variable} ${notoSerifSC.variable}`}
    >
      <head>
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
      </head>
      <body className={manrope.className}>
        <QueryProvider>
          <GlobalSyncIndicator />
          <Breadcrumbs />
          {children}
        </QueryProvider>
      </body>
    </html>
  );
}
