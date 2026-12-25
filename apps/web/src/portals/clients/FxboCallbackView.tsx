'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { ProblemAlert } from '@/components/ui/StateBlocks';
import { sanitizePortalReturnTo } from '@/portals/shared/portal-http-client';
import type { SupportedLocale } from '@/lib/i18n/locale-context';
import { useClientAuth } from './auth-context';

export function FxboCallbackView({ locale }: { locale: SupportedLocale }) {
  const isAr = locale === 'ar';
  const router = useRouter();
  const searchParams = useSearchParams();
  const { completeFxboSso } = useClientAuth();

  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>('verifying');
  const [error, setError] = useState<unknown>(null);
  const executedRef = useRef(false);

  useEffect(() => {
    if (executedRef.current) return;
    executedRef.current = true;

    const code = searchParams.get('code') ?? '';
    const state = searchParams.get('state') ?? '';
    const nonceParam = searchParams.get('nonce') ?? '';

    let storedState = '';
    let storedNonce = '';
    let returnTo = `/${locale}/clients`;

    try {
      storedState = window.sessionStorage.getItem('infinox_fxbo_state') ?? '';
      storedNonce = window.sessionStorage.getItem('infinox_fxbo_nonce') ?? '';
      returnTo = sanitizePortalReturnTo(
        window.sessionStorage.getItem('infinox_fxbo_return'),
        'clients',
        returnTo,
      );
    } catch {
      storedState = '';
    }

    const nonce = nonceParam || storedNonce;

    if (!code || !state || !nonce) {
      Promise.resolve().then(() => {
        setStatus('error');
        setError(
          new Error(
            isAr
              ? 'معاملات التحقق من الدخول الموحد (code / state / nonce) غير مكتملة.'
              : 'SSO callback verification parameters (code / state / nonce) are missing.',
          ),
        );
      });
      return;
    }

    // Strict client-side CSRF state check (server also validates single-use state + nonce in Redis).
    if (storedState && storedState !== state) {
      Promise.resolve().then(() => {
        setStatus('error');
        setError(
          new Error(
            isAr
              ? 'فشل التحقق الأمني من رمز الجلسة (state mismatch). يرجى إعادة المحاولة.'
              : 'Security state validation failed (CSRF state mismatch). Please try again.',
          ),
        );
      });
      return;
    }

    completeFxboSso({ code, state, nonce })
      .then(() => {
        try {
          window.sessionStorage.removeItem('infinox_fxbo_state');
          window.sessionStorage.removeItem('infinox_fxbo_nonce');
          window.sessionStorage.removeItem('infinox_fxbo_return');
        } catch {
          // Ignore storage cleanup error.
        }
        setStatus('success');
        window.setTimeout(() => {
          router.replace(returnTo);
        }, 700);
      })
      .catch((err) => {
        setStatus('error');
        setError(err);
      });
  }, [completeFxboSso, isAr, locale, router, searchParams]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-portal-bg px-4 py-12 text-portal-ink">
      <div className="relative w-full max-w-md overflow-hidden rounded-card border border-portal-border bg-portal-card p-8 shadow-2xl space-y-6">
        <div className="pointer-events-none absolute -end-16 -top-16 h-44 w-44 rounded-full bg-copper-core/20 blur-3xl" />

        <div className="relative text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-copper-core/50 bg-portal-accentSurface text-gold-cta">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-portal-ink">
            {isAr ? 'التحقق من دخول FXBackOffice' : 'FXBackOffice SSO Verification'}
          </h1>
          <p className="text-xs text-portal-secondary">
            {isAr
              ? 'جاري ربط جلستك المعزولة بأمان داخل بوابة الطلاب...'
              : 'Binding your isolated Student Portal session securely...'}
          </p>
        </div>

        <div className="relative">
          {status === 'verifying' ? (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <Loader2 className="h-9 w-9 animate-spin text-gold-cta" />
              <p className="text-xs text-portal-muted">
                {isAr ? 'جاري التحقق من التوقيع ورمز CSRF...' : 'Verifying state and nonce...'}
              </p>
            </div>
          ) : status === 'success' ? (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <CheckCircle2 className="h-11 w-11 text-emerald-400" />
              <p className="text-sm font-bold text-portal-ink">
                {isAr ? 'تم تسجيل الدخول بنجاح' : 'Signed in successfully'}
              </p>
              <p className="text-xs text-portal-secondary">
                {isAr ? 'جاري توجيهك إلى بوابة الطلاب...' : 'Redirecting to your Student Portal...'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <ProblemAlert error={error} />
              <Link
                href={`/${locale}/clients/login`}
                className="flex h-11 w-full items-center justify-center rounded-cta bg-gold-cta text-xs font-bold text-ink-onGold hover:bg-gold-hover"
              >
                {isAr ? 'العودة إلى تسجيل دخول الطلاب' : 'Back to Student Sign In'}
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
