import { CertificateVerificationView } from '@/components/certificates/CertificateVerificationView';
import type { SupportedLocale } from '@/lib/i18n/locale-context';

export default async function VerifyCodePage({
  params,
}: {
  params: Promise<{ locale: string; code: string }>;
}) {
  const { locale, code } = await params;
  const safeLocale: SupportedLocale = locale === 'en' ? 'en' : 'ar';
  return (
    <CertificateVerificationView
      locale={safeLocale}
      initialCode={decodeURIComponent(code)}
    />
  );
}
