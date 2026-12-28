'use client';

import { Suspense, use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Globe,
  GraduationCap,
  KeyRound,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import { InfinoxWordmark } from '@/components/layout/FloatingHeader';
import { ProblemAlert, QrCodeCanvas } from '@/components/ui/StateBlocks';
import { ENFORCE_MANDATORY_MFA, type MfaSetupResponse } from '@/lib/api/types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { useTheme } from '@/lib/theme/theme-context';
import { INSTRUCTOR_PORTAL_ROLES } from '@/portals/instructors/InstructorGuard';
import { useInstructorAuth } from '@/portals/instructors/auth-context';
import { sanitizePortalReturnTo } from '@/portals/shared/portal-http-client';
import { PortalThemeToggle } from '@/portals/shared/PortalThemeToggle';

type LoginStep = 'CREDENTIALS' | 'VERIFY_2FA' | 'SETUP_2FA' | 'RECOVERY_CODES';

function InstructorLoginContent({ locale }: { locale: SupportedLocale }) {
  const { messages, setLocale } = useLocale();
  const { isDark } = useTheme();
  const auth = useInstructorAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const nextPath = sanitizePortalReturnTo(
    searchParams.get('next'),
    'instructors',
    `/${locale}/instructors`,
  );

  const [step, setStep] = useState<LoginStep>('CREDENTIALS');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [challengeToken, setChallengeToken] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);

  const [mfaSetup, setMfaSetup] = useState<MfaSetupResponse | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const nextLocale: SupportedLocale = locale === 'ar' ? 'en' : 'ar';

  useEffect(() => {
    if (auth.loading || !auth.user) return;
    if (!INSTRUCTOR_PORTAL_ROLES.includes(auth.user.roleCode)) return;
    if (ENFORCE_MANDATORY_MFA && (auth.mfaSetupRequired || (!auth.user.mfaEnabled && auth.requireMfa))) {
      return;
    }
    if (step === 'CREDENTIALS') {
      router.replace(nextPath);
    }
  }, [auth.loading, auth.mfaSetupRequired, auth.requireMfa, auth.user, nextPath, router, step]);

  const initiateMfaSetup = async () => {
    const setupData = await auth.setup2fa();
    setMfaSetup(setupData);
    setTotpCode('');
    setStep('SETUP_2FA');
  };

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await auth.login({
        email: email.trim(),
        password,
        deviceLabel: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 80) : 'Web Instructor',
      });

      if (res.mfaRequired && res.mfaChallengeToken) {
        setChallengeToken(res.mfaChallengeToken);
        setTotpCode('');
        setUseRecoveryCode(false);
        setStep('VERIFY_2FA');
        return;
      }

      if (ENFORCE_MANDATORY_MFA && (res.mfaSetupRequired || (res.requireMfa && res.user && !res.user.mfaEnabled))) {
        await initiateMfaSetup();
        return;
      }

      router.replace(nextPath);
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify2faSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const session = await auth.verify2fa({
        challengeToken,
        code: totpCode.trim(),
        isRecoveryCode: useRecoveryCode,
      });

      if (ENFORCE_MANDATORY_MFA && (session.mfaSetupRequired || (session.requireMfa && !session.user.mfaEnabled))) {
        await initiateMfaSetup();
        return;
      }

      router.replace(nextPath);
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleEnable2faSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await auth.enable2fa(totpCode.trim());
      setRecoveryCodes(res.recoveryCodes ?? []);
      setStep('RECOVERY_CODES');
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleLocale = () => {
    setLocale(nextLocale);
    router.replace(`/${nextLocale}/instructors/login${searchParams.toString() ? `?${searchParams.toString()}` : ''}`);
  };

  return (
    <div className="relative flex min-h-screen flex-col justify-between bg-portal-bg text-portal-ink">
      <header className="flex items-center justify-between border-b border-portal-border bg-portal-header px-4 py-4 backdrop-blur sm:px-8">
        <Link href={`/${locale}`} className="inline-flex items-center gap-3">
          <InfinoxWordmark dark={!isDark} />
        </Link>
        <div className="flex items-center gap-2">
          <PortalThemeToggle syncApi={false} portalHeader="INSTRUCTORS" />
          <button
            type="button"
            onClick={handleToggleLocale}
            className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-portal-border bg-portal-card px-3 text-xs font-semibold text-portal-ink hover:border-gold-cta hover:text-gold-cta"
          >
            <Globe className="h-3.5 w-3.5" />
            <span dir="ltr">{locale === 'ar' ? 'EN' : 'AR'}</span>
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10">
        <div className="rounded-card border border-portal-border bg-portal-card p-6 shadow-2xl sm:p-8 space-y-6">
          <div className="space-y-2 text-center">
            <span className="inline-flex items-center gap-1.5 rounded border border-copper-core/50 bg-portal-accentSurface px-2.5 py-1 text-[11px] font-bold text-portal-accentInk">
              <GraduationCap className="h-3.5 w-3.5 text-gold-cta" />
              <span>{messages.portals.instructorsPortal}</span>
            </span>
            <h1 className="text-xl font-bold text-portal-ink">
              {step === 'CREDENTIALS'
                ? (locale === 'ar' ? 'تسجيل دخول المحاضرين المعتمدين' : 'Accredited Instructor Sign In')
                : step === 'VERIFY_2FA'
                  ? messages.portals.mfaVerifyTitle
                  : messages.portals.mfaSetupTitle}
            </h1>
            <p className="text-xs leading-relaxed text-portal-secondary">
              {step === 'CREDENTIALS'
                ? (locale === 'ar'
                    ? 'إدارة الكورسات، الجلسات المباشرة، وتصحيح الاختبارات المقالية.'
                    : 'Manage courses, live sessions, and essay grading.')
                : step === 'VERIFY_2FA'
                  ? messages.portals.mfaVerifySubtitle
                  : messages.portals.mfaSetupSubtitle}
            </p>
          </div>

          {auth.sessionExpiredNotice ? (
            <div className="flex items-start gap-2.5 rounded-lg border border-copper-glow/60 bg-portal-accentSurface p-3 text-xs text-portal-ink">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-gold-cta" />
              <span>{messages.portals.sessionExpired}</span>
            </div>
          ) : null}

          <div className="flex items-start gap-2 rounded-lg border border-copper-core/40 bg-portal-accentSurface p-3 text-[11px] text-portal-ink">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-gold-cta" />
            <span>
              {locale === 'ar'
                ? 'الحسابات في بوابة المحاضرين يتم إنشاؤها واعتمادها حصرياً من قِبل إدارة الأكاديمية (لا يوجد تسجيل ذاتي).'
                : 'Instructor portal accounts are provisioned exclusively by Academy Administration (no self-registration).'}
            </span>
          </div>

          {error ? <ProblemAlert error={error} /> : null}

          {step === 'CREDENTIALS' ? (
            <form onSubmit={(e) => void handleCredentialsSubmit(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="instructor-email" className="block text-xs font-medium text-portal-secondary">
                  {messages.auth.emailLabel}
                </label>
                <input
                  id="instructor-email"
                  type="email"
                  autoComplete="username"
                  required
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="instructor@infinox-academy.local"
                  className="h-11 w-full rounded-cta border border-portal-border bg-portal-input px-3.5 text-sm text-portal-ink placeholder:text-portal-muted focus:border-gold-cta focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="instructor-password" className="block text-xs font-medium text-portal-secondary">
                    {messages.auth.passwordLabel}
                  </label>
                  <Link
                    href={`/${locale}/forgot-password`}
                    className="text-[11px] font-medium text-portal-accentInk hover:text-gold-cta"
                  >
                    {messages.auth.forgotPasswordLink}
                  </Link>
                </div>
                <div className="relative">
                  <input
                    id="instructor-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    dir="ltr"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-11 w-full rounded-cta border border-portal-border bg-portal-input ps-3.5 pe-10 text-sm text-portal-ink focus:border-gold-cta focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? messages.auth.hidePassword : messages.auth.showPassword}
                    className="absolute inset-y-0 end-2.5 my-auto inline-flex h-8 w-8 items-center justify-center text-portal-muted hover:text-portal-ink"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-cta bg-gold-cta text-xs font-bold text-ink-onGold transition-colors hover:bg-gold-hover disabled:opacity-50"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                <span>{messages.auth.loginButton}</span>
              </button>
            </form>
          ) : null}

          {step === 'VERIFY_2FA' ? (
            <form onSubmit={(e) => void handleVerify2faSubmit(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="instructor-2fa-code" className="block text-xs font-medium text-portal-secondary">
                  {messages.portals.mfaCodeLabel}
                </label>
                <input
                  id="instructor-2fa-code"
                  type="text"
                  inputMode={useRecoveryCode ? 'text' : 'numeric'}
                  maxLength={useRecoveryCode ? 24 : 8}
                  required
                  dir="ltr"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder={useRecoveryCode ? 'XXXX-XXXX' : '123456'}
                  className="h-11 w-full rounded-cta border border-portal-border bg-portal-input px-3.5 font-mono text-sm tracking-widest text-portal-ink focus:border-gold-cta focus:outline-none"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-portal-secondary cursor-pointer">
                <input
                  type="checkbox"
                  checked={useRecoveryCode}
                  onChange={(e) => setUseRecoveryCode(e.target.checked)}
                  className="accent-gold-cta"
                />
                <span>{messages.portals.mfaRecoveryLabel}</span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setStep('CREDENTIALS');
                    setError(null);
                  }}
                  className="h-11 rounded-cta border border-portal-border px-4 text-xs font-semibold text-portal-secondary hover:text-portal-ink"
                >
                  {messages.common.previous}
                </button>
                <button
                  type="submit"
                  disabled={submitting || totpCode.trim().length < 6}
                  className="flex h-11 flex-1 items-center justify-center gap-2 rounded-cta bg-gold-cta text-xs font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  <span>{messages.auth.mfaVerifyButton}</span>
                </button>
              </div>
            </form>
          ) : null}

          {step === 'SETUP_2FA' && mfaSetup ? (
            <form onSubmit={(e) => void handleEnable2faSubmit(e)} className="space-y-4">
              {mfaSetup.otpauthUrl ? (
                <div className="flex justify-center">
                  <QrCodeCanvas value={mfaSetup.otpauthUrl} size={172} alt={messages.auth.mfaQrAlt} />
                </div>
              ) : null}

              <div className="rounded-lg border border-portal-border bg-portal-elevated p-3 space-y-1">
                <p className="text-[11px] font-medium text-portal-muted">{messages.portals.mfaSecretLabel}</p>
                <p dir="ltr" className="ltr-code font-mono text-xs font-semibold text-portal-ink break-all">
                  {mfaSetup.secret}
                </p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="instructor-enable-2fa" className="block text-xs font-medium text-portal-secondary">
                  {messages.portals.mfaCodeLabel}
                </label>
                <input
                  id="instructor-enable-2fa"
                  type="text"
                  inputMode="numeric"
                  maxLength={8}
                  required
                  dir="ltr"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="123456"
                  className="h-11 w-full rounded-cta border border-portal-border bg-portal-input px-3.5 font-mono text-sm tracking-widest text-portal-ink focus:border-gold-cta focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || totpCode.trim().length < 6}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-cta bg-gold-cta text-xs font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                <span>{messages.portals.mfaEnableBtn}</span>
              </button>
            </form>
          ) : null}

          {step === 'RECOVERY_CODES' ? (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-portal-secondary">
                {messages.portals.mfaRecoverySavedNotice}
              </p>
              <div className="grid grid-cols-2 gap-2 rounded-lg border border-portal-border bg-portal-elevated p-4">
                {recoveryCodes.map((code) => (
                  <code key={code} dir="ltr" className="ltr-code font-mono text-xs font-bold text-portal-ink">
                    {code}
                  </code>
                ))}
              </div>
              <button
                type="button"
                onClick={() => router.replace(nextPath)}
                className="flex h-11 w-full items-center justify-center rounded-cta bg-gold-cta text-xs font-bold text-ink-onGold hover:bg-gold-hover"
              >
                {messages.portals.goToPortalHome}
              </button>
            </div>
          ) : null}
        </div>
      </main>

      <footer className="border-t border-portal-border px-4 py-4 text-center text-[11px] text-portal-muted">
        {messages.footer.copyright}
      </footer>
    </div>
  );
}

export default function InstructorPortalLoginPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';

  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-portal-bg">
          <Loader2 className="h-8 w-8 animate-spin text-gold-cta" />
        </div>
      }
    >
      <InstructorLoginContent locale={locale} />
    </Suspense>
  );
}
