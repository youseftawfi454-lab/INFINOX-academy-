'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { CheckCircle2, Loader2, Mail } from 'lucide-react';
import { AuthCardFrame } from '@/components/auth/AuthCardFrame';
import { ProblemAlert } from '@/components/ui/StateBlocks';
import { authApi } from '@/lib/api/services';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export default function ForgotPasswordPage() {
  const params = useParams<{ locale: string }>();
  const locale: SupportedLocale = params?.locale === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();

  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await authApi.forgotPassword(email.trim().toLowerCase());
      setSubmitted(true);
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCardFrame
      title={messages.auth.forgotTitle}
      subtitle={messages.auth.forgotSubtitle}
      footer={
        <Link href={`/${locale}/login`} className="font-semibold text-gold-cta hover:underline">
          {messages.auth.backToLogin}
        </Link>
      }
    >
      {submitted ? (
        <div className="flex flex-col items-center py-4 text-center space-y-3">
          <CheckCircle2 className="h-12 w-12 text-emerald-400" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-white">{messages.auth.forgotSuccessTitle}</h2>
          <p className="text-sm text-ink-secondary">{messages.auth.forgotSuccessDetail}</p>
        </div>
      ) : (
        <div className="space-y-4">
          <ProblemAlert error={error} />
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="forgot-email" className="block text-xs font-medium text-ink-secondary">
                {messages.auth.emailLabel}
              </label>
              <input
                id="forgot-email"
                type="email"
                required
                autoComplete="email"
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="trader@example.com"
                className="h-11 w-full rounded-cta border border-line-dark bg-black px-3.5 text-sm text-white focus:border-gold-cta focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !email}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-cta bg-gold-cta text-sm font-bold text-ink-onGold transition-colors hover:bg-gold-hover disabled:opacity-50"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
              <span>{messages.auth.sendResetButton}</span>
            </button>
          </form>
        </div>
      )}
    </AuthCardFrame>
  );
}
