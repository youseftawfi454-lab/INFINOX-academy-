'use client';

import { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import type { SupportedLocale } from '@/lib/i18n/locale-context';
import { FxboCallbackView } from '@/portals/clients/FxboCallbackView';

export default function ClientFxboCallbackPage() {
  const params = useParams<{ locale: string }>();
  const locale: SupportedLocale = params?.locale === 'en' ? 'en' : 'ar';

  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-portal-bg">
          <Loader2 className="h-8 w-8 animate-spin text-gold-cta" />
        </div>
      }
    >
      <FxboCallbackView locale={locale} />
    </Suspense>
  );
}
