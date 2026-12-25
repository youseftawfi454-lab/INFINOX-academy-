'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { Check, CheckCircle2, KeyRound, Loader2 } from 'lucide-react';
import { AuthCardFrame } from '@/components/auth/AuthCardFrame';
import { ProblemAlert } from '@/components/ui/StateBlocks';
import { authApi } from '@/lib/api/services';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { isPasswordStrong } from '@/lib/security/safe-text';

function ResetPasswordContent() {
  const params = useParams<{ locale: string }>();
  const locale: SupportedLocale = params?.locale === 'en' ? 'en' : 'ar';
  const searchParams = useSearchParams();
  const { messages } = useLocale();

  const initialToken = searchParams.get('token') ?? '';
  const [token, setToken] = useState(initialToken);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const checks = {
    length: newPassword.length >= 10,
    upper: /[A-Z]/.test(newPassword),
    lower: /[a-z]/.test(newPassword),
    digit: /\d/.test(newPassword),
    special: /[^A-Za-z0-9]/.test(newPassword),
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    if (token.trim().length < 16) {
      setError(new Error(messages.auth.resetTokenMissing));
      return;
    }
    if (!isPasswordStrong(newPassword)) {
      setError(new Error(messages.auth.validationPasswordPolicy));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(new Error(messages.auth.validationPasswordMatch));
      return;
    }

    setSubmitting(true);
    try {
      await authApi.resetPassword(token.trim(), newPassword);
      setDone(true);
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCardFrame
      title={messages.auth.resetTitle}
      subtitle={messages.auth.resetSubtitle}
      footer={
        <Link href={`/${locale}/login`} className="font-semibold text-gold-cta hover:underline">
          {messages.auth.backToLogin}
        </Link>
      }
    >
      {done ? (
        <div className="flex flex-col items-center py-4 text-center space-y-4">
          <CheckCircle2 className="h-12 w-12 text-emerald-400" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-white">{messages.auth.resetSuccessTitle}</h2>
          <p className="text-sm text-ink-secondary">{messages.auth.resetSuccessDetail}</p>
          <Link
            href={`/${locale}/login`}
            className="inline-flex h-11 items-center justify-center rounded-cta bg-gold-cta px-6 text-sm font-bold text-ink-onGold"
          >
            {messages.auth.loginButton}
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          <ProblemAlert error={error} />
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {!initialToken ? (
              <div className="space-y-1.5">
                <label htmlFor="reset-token" className="block text-xs font-medium text-ink-secondary">
                  {messages.auth.resetTokenLabel}
                </label>
                <input
                  id="reset-token"
                  type="text"
                  dir="ltr"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  className="h-11 w-full rounded-cta border border-line-dark bg-black px-3.5 font-mono text-xs text-white focus:border-gold-cta focus:outline-none"
                />
              </div>
            ) : null}

            <div className="space-y-1.5">
              <label htmlFor="reset-new-pw" className="block text-xs font-medium text-ink-secondary">
                {messages.auth.newPasswordLabel}
              </label>
              <input
                id="reset-new-pw"
                type="password"
                dir="ltr"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="h-11 w-full rounded-cta border border-line-dark bg-black px-3.5 text-sm text-white focus:border-gold-cta focus:outline-none"
              />
              <ul className="grid grid-cols-1 gap-1 pt-1 sm:grid-cols-2">
                {[
                  { ok: checks.length, label: messages.auth.pwRuleLength },
                  { ok: checks.upper, label: messages.auth.pwRuleUpper },
                  { ok: checks.lower, label: messages.auth.pwRuleLower },
                  { ok: checks.digit, label: messages.auth.pwRuleDigit },
                  { ok: checks.special, label: messages.auth.pwRuleSpecial },
                ].map((r) => (
                  <li key={r.label} className={`flex items-center gap-1.5 text-[11px] ${r.ok ? 'text-emerald-400' : 'text-ink-muted'}`}>
                    <Check className="h-3 w-3" />
                    <span>{r.label}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reset-confirm-pw" className="block text-xs font-medium text-ink-secondary">
                {messages.auth.confirmPasswordLabel}
              </label>
              <input
                id="reset-confirm-pw"
                type="password"
                dir="ltr"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="h-11 w-full rounded-cta border border-line-dark bg-black px-3.5 text-sm text-white focus:border-gold-cta focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-cta bg-gold-cta text-sm font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
              <span>{messages.auth.resetButton}</span>
            </button>
          </form>
        </div>
      )}
    </AuthCardFrame>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-lg px-4 py-20"><div className="h-80 animate-pulse rounded-card border border-line-dark bg-surface-card" /></div>}>
      <ResetPasswordContent />
    </Suspense>
  );
}
