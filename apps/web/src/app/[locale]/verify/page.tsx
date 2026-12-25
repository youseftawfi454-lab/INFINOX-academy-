import { CertificateVerificationView } from '@/components/certificates/CertificateVerificationView';
import type { SupportedLocale } from '@/lib/i18n/locale-context';

export default async function VerifyLandingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const safeLocale: SupportedLocale = locale === 'en' ? 'en' : 'ar';
  return <CertificateVerificationView locale={safeLocale} />;
}
