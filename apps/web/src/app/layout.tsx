import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { Cairo, IBM_Plex_Sans_Arabic, JetBrains_Mono } from 'next/font/google';
import { AuthProvider } from '@/lib/auth/auth-context';
import { MotionProvider } from '@/components/layout/MotionProvider';
import { LocaleProvider } from '@/lib/i18n/locale-context';
import { ThemeProvider } from '@/lib/theme/theme-context';
import {
  normalizeThemeMode,
  THEME_COOKIE_NAME,
  type AcademyThemeMode,
} from '@/lib/theme/theme-utils';
import './globals.css';

const ibmPlexArabic = IBM_Plex_Sans_Arabic({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-ibm-arabic',
  display: 'swap',
});

const cairo = Cairo({
  subsets: ['arabic', 'latin'],
  weight: ['400', '600', '700'],
  variable: '--font-cairo',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://academy.infinox.com';

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#000000' },
    { media: '(prefers-color-scheme: light)', color: '#f8f9fb' },
  ],
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  manifest: '/manifest.webmanifest',
  title: {
    default: 'أكاديمية INFINOX التعليمية | INFINOX Trading Academy',
    template: '%s | أكاديمية INFINOX التعليمية',
  },
  description:
    'تعلم التداول وإدارة المخاطر عبر أربعة مستويات منظمة، دروس مشفّرة، جلسات مباشرة، وشهادات رقمية موثّقة من وسيط عالمي تأسس عام 2009.',
  alternates: {
    canonical: '/',
    languages: {
      ar: '/',
      en: '/?lang=en',
    },
  },
  openGraph: {
    type: 'website',
    locale: 'ar_AE',
    alternateLocale: ['en_GB'],
    url: siteUrl,
    siteName: 'INFINOX Trading Academy',
    title: 'أكاديمية INFINOX التعليمية — مبني للمتداولين ومدعوم بالخبرة',
    description:
      'مسارات تعليمية متدرجة من المبتدئ حتى الاحترافي، كتب مرجعية، جلسات تداول مباشرة، وشهادات موثّقة برمز QR.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'أكاديمية INFINOX التعليمية | INFINOX Trading Academy',
    description:
      'منهج تعليمي منضبط لتداول العملات الأجنبية والعقود مقابل الفروقات مع حماية كاملة للمحتوى وشهادات موثّقة.',
  },
  robots: {
    index: true,
    follow: true,
  },
};

const structuredData = {
  '@context': 'https://schema.org',
  '@type': 'EducationalOrganization',
  name: 'INFINOX Trading Academy',
  alternateName: 'أكاديمية INFINOX التعليمية',
  url: siteUrl,
  foundingDate: '2009',
  description:
    'Global FX and CFD trading academy providing structured education, live market sessions, and verifiable digital certificates.',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const initialTheme: AcademyThemeMode = normalizeThemeMode(cookieStore.get(THEME_COOKIE_NAME)?.value);
  const initialLocale = cookieStore.get('infinox_locale')?.value === 'en' ? 'en' : 'ar';
  const htmlThemeAttr = initialTheme === 'LIGHT' ? 'light' : 'dark';

  return (
    <html
      lang={initialLocale}
      dir={initialLocale === 'en' ? 'ltr' : 'rtl'}
      data-theme={htmlThemeAttr}
      className={`${initialTheme === 'DARK' ? 'dark ' : ''}${ibmPlexArabic.variable} ${cairo.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(structuredData).replace(/</g, '\\u003c'),
          }}
        />
      </head>
      <body className="min-h-screen bg-[var(--bg-canvas)] font-arabic text-[var(--text-primary)] antialiased">
        <ThemeProvider initialTheme={initialTheme}>
          <LocaleProvider initialLocale={initialLocale}>
            <MotionProvider>
              <AuthProvider>{children}</AuthProvider>
            </MotionProvider>
          </LocaleProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
