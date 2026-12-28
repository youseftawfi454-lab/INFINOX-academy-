'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { AuthCardFrame } from '@/components/auth/AuthCardFrame';
import { ProblemAlert, QrCodeCanvas } from '@/components/ui/StateBlocks';
import { authApi } from '@/lib/api/services';
import { ENFORCE_MANDATORY_MFA, type MfaSetupResponse } from '@/lib/api/types';
import { useAuth } from '@/lib/auth/auth-context';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { getDeviceLabel } from '@/lib/security/device-fingerprint';
import { sanitizeReturnTo } from '@/lib/api/http-client';

function MfaContent() {
  const params = useParams<{ locale: string }>();
  const locale: SupportedLocale = params?.locale === 'en' ? 'en' : 'ar';
  const router = useRouter();
  const searchParams = useSearchParams();
  const { messages } = useLocale();
  const { user, setAuthenticatedUser, mfaSetupRequired } = useAuth();

  const isVerifyMode = searchParams.get('mode') === 'verify';
  const isMandatoryQuery = searchParams.get('setup') === 'required';

  const [code, setCode] = useState('');
  const [setupData, setSetupData] = useState<MfaSetupResponse | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [loadingSetup, setLoadingSetup] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedCodes, setCopiedCodes] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [enabledSuccess, setEnabledSuccess] = useState(false);

  const loadSetup = useCallback(async () => {
    setError(null);
    setLoadingSetup(true);
    try {
      const data = await authApi.setupMfa();
      setSetupData(data);
    } catch (err) {
      setError(err);
    } finally {
      setLoadingSetup(false);
    }
  }, []);

  useEffect(() => {
    if (!isVerifyMode && user && !user.mfaEnabled && !setupData && !loadingSetup) {
      void loadSetup();
    }
  }, [isVerifyMode, user, setupData, loadingSetup, loadSetup]);

  const handleVerifyLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      let challengeToken = '';
      let returnTo = `/${locale}/courses`;
      try {
        challengeToken = window.sessionStorage.getItem('infinox_mfa_challenge') ?? '';
        returnTo = sanitizeReturnTo(window.sessionStorage.getItem('infinox_mfa_return'), returnTo);
      } catch {
        challengeToken = '';
      }

      if (!challengeToken) {
        throw new Error(messages.auth.mfaChallengeMissing);
      }

      const session = await authApi.verifyMfaLogin({
        mfaChallengeToken: challengeToken,
        code: code.trim(),
        deviceLabel: getDeviceLabel(),
      });

      try {
        window.sessionStorage.removeItem('infinox_mfa_challenge');
        window.sessionStorage.removeItem('infinox_mfa_return');
      } catch {
        // Ignore cleanup issues.
      }

      setAuthenticatedUser(session.user);
      router.push(returnTo);
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleEnableMfa = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await authApi.enableMfa(code.trim());
      setAuthenticatedUser(res.user);
      setRecoveryCodes(res.recoveryCodes ?? []);
      setEnabledSuccess(true);
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const copyText = async (value: string, type: 'secret' | 'codes') => {
    try {
      await navigator.clipboard.writeText(value);
      if (type === 'secret') {
        setCopiedKey(true);
        setTimeout(() => setCopiedKey(false), 1800);
      } else {
        setCopiedCodes(true);
        setTimeout(() => setCopiedCodes(false), 1800);
      }
    } catch {
      // Clipboard API unavailable.
    }
  };

  if (isVerifyMode) {
    return (
      <AuthCardFrame
        title={messages.auth.mfaVerifyTitle}
        subtitle={messages.auth.mfaVerifySubtitle}
        footer={
          <Link href={`/${locale}/login`} className="font-semibold text-gold-cta hover:underline">
            {messages.auth.backToLogin}
          </Link>
        }
      >
        <div className="space-y-4">
          <ProblemAlert error={error} />
          <form onSubmit={handleVerifyLogin} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="mfa-verify-code" className="block text-xs font-medium text-ink-secondary">
                {messages.auth.mfaCodeLabel}
              </label>
              <input
                id="mfa-verify-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                dir="ltr"
                maxLength={20}
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="000000"
                className="h-12 w-full rounded-cta border border-line-dark bg-black text-center font-mono text-xl tracking-[0.35em] text-white focus:border-gold-cta focus:outline-none"
              />
              <p className="text-[11px] text-ink-muted">{messages.auth.mfaRecoveryHint}</p>
            </div>
            <button
              type="submit"
              disabled={submitting || code.trim().length < 6}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-cta bg-gold-cta text-sm font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
              <span>{messages.auth.mfaVerifyButton}</span>
            </button>
          </form>
        </div>
      </AuthCardFrame>
    );
  }

  return (
    <AuthCardFrame
      title={messages.auth.mfaSetupTitle}
      subtitle={messages.auth.mfaSetupSubtitle}
      footer={
        <Link href={`/${locale}/courses`} className="font-semibold text-gold-cta hover:underline">
          {messages.auth.goToCoursesButton}
        </Link>
      }
    >
      <div className="space-y-5">
        <div
          className={`flex items-start gap-3 rounded-lg border p-3.5 text-xs leading-relaxed ${
            ENFORCE_MANDATORY_MFA && (mfaSetupRequired || isMandatoryQuery)
              ? 'border-copper-glow bg-copper-deep/30 text-gold-cta'
              : 'border-line-dark bg-[#141414] text-ink-secondary'
          }`}
        >
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-gold-cta" />
          <p>{messages.auth.mfaRolePolicyNote}</p>
        </div>

        <ProblemAlert error={error} />

        {enabledSuccess ? (
          <div className="space-y-4">
            <div className="flex flex-col items-center gap-2 py-2 text-center">
              <CheckCircle2 className="h-11 w-11 text-emerald-400" />
              <h2 className="text-lg font-semibold text-white">{messages.auth.mfaEnabledTitle}</h2>
              <p className="text-xs text-ink-secondary">{messages.auth.mfaEnabledDetail}</p>
            </div>

            {recoveryCodes.length > 0 ? (
              <div className="rounded-lg border border-gold-cta/40 bg-black p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-gold-cta">
                    {messages.auth.mfaRecoveryCodesTitle}
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText(recoveryCodes.join('\n'), 'codes')}
                    className="inline-flex items-center gap-1 rounded border border-line-dark px-2.5 py-1 text-[11px] text-white hover:border-gold-cta"
                  >
                    <Copy className="h-3 w-3" />
                    <span>{copiedCodes ? messages.common.copied : messages.common.copy}</span>
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 font-mono text-xs text-white" dir="ltr">
                  {recoveryCodes.map((rc) => (
                    <div key={rc} className="rounded border border-line-dark bg-surface-card px-2.5 py-1.5 text-center">
                      {rc}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <Link
              href={`/${locale}/courses`}
              className="flex h-11 w-full items-center justify-center rounded-cta bg-gold-cta text-sm font-bold text-ink-onGold"
            >
              {messages.auth.goToCoursesButton}
            </Link>
          </div>
        ) : user?.mfaEnabled ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <ShieldCheck className="h-12 w-12 text-emerald-400" />
            <h2 className="text-lg font-semibold text-white">{messages.auth.mfaAlreadyActiveTitle}</h2>
            <p className="text-sm text-ink-secondary">{messages.auth.mfaAlreadyActiveDetail}</p>
          </div>
        ) : !user ? (
          <div className="space-y-4 py-4 text-center">
            <p className="text-sm text-ink-secondary">{messages.auth.mfaLoginRequired}</p>
            <Link
              href={`/${locale}/login?next=/${locale}/mfa`}
              className="inline-flex h-11 items-center justify-center rounded-cta bg-gold-cta px-6 text-sm font-bold text-ink-onGold"
            >
              {messages.auth.loginButton}
            </Link>
          </div>
        ) : loadingSetup ? (
          <div className="flex flex-col items-center gap-3 py-8">
            <Loader2 className="h-8 w-8 animate-spin text-gold-cta" />
            <p className="text-xs text-ink-secondary">{messages.common.loading}</p>
          </div>
        ) : setupData ? (
          <div className="space-y-5">
            <div className="flex flex-col items-center gap-3">
              {setupData.qrCodeDataUrl ? (
                <div className="inline-flex rounded-xl border border-gold-cta/40 bg-white p-2.5">
                  {/* Server-returned data URL for TOTP QR code */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={setupData.qrCodeDataUrl}
                    alt={messages.auth.mfaQrAlt}
                    width={190}
                    height={190}
                  />
                </div>
              ) : (
                <QrCodeCanvas value={setupData.otpauthUrl} size={190} alt={messages.auth.mfaQrAlt} />
              )}

              <div className="w-full rounded-lg border border-line-dark bg-black p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-ink-muted">{messages.auth.mfaSecretLabel}</span>
                  <button
                    type="button"
                    onClick={() => void copyText(setupData.secret, 'secret')}
                    className="inline-flex items-center gap-1 text-[11px] text-gold-cta hover:underline"
                  >
                    <Copy className="h-3 w-3" />
                    <span>{copiedKey ? messages.common.copied : messages.common.copy}</span>
                  </button>
                </div>
                <p dir="ltr" className="mt-1 break-all font-mono text-xs text-white">
                  {setupData.secret}
                </p>
              </div>
            </div>

            <form onSubmit={handleEnableMfa} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <label htmlFor="mfa-setup-code" className="block text-xs font-medium text-ink-secondary">
                  {messages.auth.mfaConfirmCodeLabel}
                </label>
                <input
                  id="mfa-setup-code"
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  maxLength={6}
                  pattern="\d{6}"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="h-12 w-full rounded-cta border border-line-dark bg-black text-center font-mono text-xl tracking-[0.4em] text-white focus:border-gold-cta focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || code.length !== 6}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-cta bg-gold-cta text-sm font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                <span>{messages.auth.mfaEnableButton}</span>
              </button>
            </form>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void loadSetup()}
            className="flex h-11 w-full items-center justify-center rounded-cta bg-gold-cta text-sm font-bold text-ink-onGold"
          >
            {messages.common.retry}
          </button>
        )}
      </div>
    </AuthCardFrame>
  );
}

export default function MfaPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-lg px-4 py-20"><div className="h-96 animate-pulse rounded-card border border-line-dark bg-surface-card" /></div>}>
      <MfaContent />
    </Suspense>
  );
}
