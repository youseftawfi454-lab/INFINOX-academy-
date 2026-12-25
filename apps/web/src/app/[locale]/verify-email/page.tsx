'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { CheckCircle2, Loader2, MailCheck, RefreshCw } from 'lucide-react';
import { AuthCardFrame } from '@/components/auth/AuthCardFrame';
import { ProblemAlert } from '@/components/ui/StateBlocks';
import { authApi } from '@/lib/api/services';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

function VerifyEmailContent() {
  const params = useParams<{ locale: string }>();
  const locale: SupportedLocale = params?.locale === 'en' ? 'en' : 'ar';
  const searchParams = useSearchParams();
  const { messages } = useLocale();

  const tokenParam = searchParams.get('token') ?? '';
  const emailParam = searchParams.get('email') ?? '';
  const [email, setEmail] = useState(emailParam);
  const [verifying, setVerifying] = useState(Boolean(tokenParam));
  const [verified, setVerified] = useState(false);
  const [resendDone, setResendDone] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const verifyWithToken = useCallback(async (rawToken: string) => {
    setError(null);
    setVerifying(true);
    try {
      await authApi.verifyEmail(rawToken);
      setVerified(true);
    } catch (err) {
      setError(err);
    } finally {
      setVerifying(false);
    }
  }, []);

  useEffect(() => {
    if (tokenParam) {
      void verifyWithToken(tokenParam);
    }
  }, [tokenParam, verifyWithToken]);

  const handleResend = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setResendDone(false);
    setResending(true);
    try {
      await authApi.resendVerification(email.trim().toLowerCase());
      setResendDone(true);
    } catch (err) {
      setError(err);
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthCardFrame
      title={messages.auth.verifyEmailTitle}
      subtitle={messages.auth.verifyEmailSubtitle}
      footer={
        <Link href={`/${locale}/login`} className="font-semibold text-gold-cta hover:underline">
          {messages.auth.backToLogin}
        </Link>
      }
    >
      {verifying ? (
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <Loader2 className="h-10 w-10 animate-spin text-gold-cta" />
          <p className="text-sm text-ink-secondary">{messages.auth.verifyingEmailLabel}</p>
        </div>
      ) : verified ? (
        <div className="flex flex-col items-center gap-4 py-4 text-center">
          <CheckCircle2 className="h-12 w-12 text-emerald-400" />
          <h2 className="text-lg font-semibold text-white">{messages.auth.emailVerifiedTitle}</h2>
          <p className="text-sm text-ink-secondary">{messages.auth.emailVerifiedDetail}</p>
          <Link
            href={`/${locale}/courses`}
            className="inline-flex h-11 items-center justify-center rounded-cta bg-gold-cta px-6 text-sm font-bold text-ink-onGold"
          >
            {messages.auth.goToCoursesButton}
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-lg border border-line-dark bg-[#141414] p-3.5 text-xs text-ink-secondary">
            <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-copper-amber" />
            <p>{messages.auth.verifyEmailHint}</p>
          </div>

          <ProblemAlert error={error} />

          {resendDone ? (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/30 p-3 text-xs text-emerald-300">
              {messages.auth.resendSuccessMessage}
            </div>
          ) : null}

          <form onSubmit={handleResend} className="space-y-3" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="verify-email-input" className="block text-xs font-medium text-ink-secondary">
                {messages.auth.emailLabel}
              </label>
              <input
                id="verify-email-input"
                type="email"
                required
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="trader@example.com"
                className="h-11 w-full rounded-cta border border-line-dark bg-black px-3.5 text-sm text-white focus:border-gold-cta focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={resending || !email}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-cta border border-gold-cta/70 bg-transparent text-sm font-semibold text-gold-cta transition-colors hover:bg-gold-cta hover:text-ink-onGold disabled:opacity-50"
            >
              {resending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              <span>{messages.auth.resendVerificationButton}</span>
            </button>
          </form>
        </div>
      )}
    </AuthCardFrame>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-lg px-4 py-20"><div className="h-72 animate-pulse rounded-card border border-line-dark bg-surface-card" /></div>}>
      <VerifyEmailContent />
    </Suspense>
  );
}
