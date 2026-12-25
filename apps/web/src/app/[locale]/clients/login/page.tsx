'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { InfinoxWordmark } from '@/components/layout/FloatingHeader';
import { ProblemAlert } from '@/components/ui/StateBlocks';
import { PortalThemeToggle } from '@/portals/shared/PortalThemeToggle';
import { sanitizePortalReturnTo } from '@/portals/shared/portal-http-client';
import { useClientAuth } from '@/portals/clients/auth-context';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { useTheme } from '@/lib/theme/theme-context';
import { isSafeHttpUrl } from '@/lib/security/safe-text';

function ClientLoginContent() {
  const params = useParams<{ locale: string }>();
  const locale: SupportedLocale = params?.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { dir, setLocale } = useLocale();
  const { isDark } = useTheme();
  const { user, loading, sessionExpiredNotice, login, verify2fa, initiateFxboSso } = useClientAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [useRecovery, setUseRecovery] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [ssoLoading, setSsoLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const nextPath = sanitizePortalReturnTo(
    searchParams.get('next'),
    'clients',
    `/${locale}/clients`,
  );

  useEffect(() => {
    if (!loading && user) {
      router.replace(nextPath);
    }
  }, [loading, user, nextPath, router]);

  const handleToggleLocale = () => {
    const nextLocale: SupportedLocale = locale === 'ar' ? 'en' : 'ar';
    setLocale(nextLocale);
    if (pathname?.startsWith(`/${locale}`)) {
      router.push(pathname.replace(new RegExp(`^/${locale}(?=/|$)`), `/${nextLocale}`));
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await login({ email: email.trim().toLowerCase(), password });
      if (res.mfaRequired && res.mfaChallengeToken) {
        setChallengeToken(res.mfaChallengeToken);
        return;
      }
      router.replace(nextPath);
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challengeToken) return;
    setError(null);
    setSubmitting(true);
    try {
      await verify2fa({
        challengeToken,
        code: mfaCode.trim(),
        isRecoveryCode: useRecovery,
      });
      router.replace(nextPath);
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleFxboSso = async () => {
    setError(null);
    setSsoLoading(true);
    try {
      const res = await initiateFxboSso({ locale, returnTo: nextPath });
      if (!isSafeHttpUrl(res.authorizationUrl)) {
        throw new Error(
          isAr ? 'رابط الدخول الموحد غير صالح.' : 'Invalid SSO authorization URL.',
        );
      }
      try {
        window.sessionStorage.setItem('infinox_fxbo_state', res.state);
        if (res.nonce) {
          window.sessionStorage.setItem('infinox_fxbo_nonce', res.nonce);
        }
        window.sessionStorage.setItem('infinox_fxbo_return', nextPath);
      } catch {
        // Ignore storage error; server validates state/nonce.
      }
      window.location.assign(res.authorizationUrl);
    } catch (err) {
      setError(err);
      setSsoLoading(false);
    }
  };

  const ArrowIcon = dir === 'rtl' ? ArrowLeft : ArrowRight;

  return (
    <div className="relative flex min-h-screen flex-col justify-between bg-portal-bg px-4 py-8 text-portal-ink">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-24 start-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-copper-core/20 blur-3xl" />
      </div>

      {/* Top Bar */}
      <header className="relative mx-auto flex w-full max-w-5xl items-center justify-between gap-3">
        <Link href={`/${locale}`} className="inline-flex items-center gap-2">
          <InfinoxWordmark dark={!isDark} />
        </Link>
        <div className="flex items-center gap-2">
          <PortalThemeToggle syncApi={false} portalHeader="CLIENTS" />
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

      {/* Main Card */}
      <main className="relative mx-auto my-8 w-full max-w-md">
        <div className="rounded-card border border-portal-border bg-portal-card p-6 sm:p-8 shadow-2xl space-y-5">
          <div className="space-y-1.5 text-center">
            <span className="inline-flex items-center gap-1.5 rounded border border-copper-core/40 bg-portal-accentSurface px-2.5 py-0.5 text-[10px] font-bold text-portal-accentInk">
              <ShieldCheck className="h-3.5 w-3.5 text-gold-cta" />
              <span>{isAr ? 'بوابة الطلاب' : 'STUDENT PORTAL'}</span>
            </span>
            <h1 className="text-xl font-bold text-portal-ink pt-1">
              {challengeToken
                ? isAr
                  ? 'التحقق الثنائي (2FA)'
                  : 'Two-Factor Verification'
                : isAr
                  ? 'تسجيل دخول الطالب'
                  : 'Student Sign In'}
            </h1>
            <p className="text-xs text-portal-secondary">
              {isAr
                ? 'تابع كورساتك المحمية، اختباراتك، شهاداتك، والجلسات المباشرة داخل جلسة معزولة.'
                : 'Access your protected courses, exams, certificates, and live sessions in an isolated session.'}
            </p>
          </div>

          {sessionExpiredNotice ? (
            <div className="rounded-lg border border-gold-cta/50 bg-gold-cta/10 p-3 text-xs text-portal-ink">
              {isAr
                ? 'انتهت صلاحية جلستك. يرجى تسجيل الدخول مرة أخرى للمتابعة.'
                : 'Your session expired. Please sign in again to continue.'}
            </div>
          ) : null}

          <ProblemAlert error={error} />

          {!challengeToken ? (
            <>
              <form onSubmit={handlePasswordSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="client-email" className="block text-xs font-medium text-portal-secondary">
                    {isAr ? 'البريد الإلكتروني' : 'Email Address'}
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute inset-y-0 start-3 my-auto h-4 w-4 text-portal-muted" />
                    <input
                      id="client-email"
                      type="email"
                      required
                      autoComplete="email"
                      dir="ltr"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="student@infinox-academy.com"
                      className="h-11 w-full rounded-cta border border-portal-border bg-portal-input ps-10 pe-3.5 text-xs text-portal-ink placeholder:text-portal-muted focus:border-gold-cta focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="client-password" className="font-medium text-portal-secondary">
                      {isAr ? 'كلمة المرور' : 'Password'}
                    </label>
                    <Link
                      href={`/${locale}/forgot-password`}
                      className="text-[11px] font-semibold text-gold-cta hover:underline"
                    >
                      {isAr ? 'نسيت كلمة المرور؟' : 'Forgot password?'}
                    </Link>
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute inset-y-0 start-3 my-auto h-4 w-4 text-portal-muted" />
                    <input
                      id="client-password"
                      type="password"
                      required
                      autoComplete="current-password"
                      dir="ltr"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="h-11 w-full rounded-cta border border-portal-border bg-portal-input ps-10 pe-3.5 text-xs text-portal-ink placeholder:text-portal-muted focus:border-gold-cta focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || ssoLoading}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-cta bg-gold-cta text-xs font-bold text-ink-onGold transition-colors hover:bg-gold-hover disabled:opacity-50"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <span>{isAr ? 'دخول إلى بوابة الطلاب' : 'Sign In to Student Portal'}</span>
                      <ArrowIcon className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-portal-border" />
                <span className="mx-3 shrink-0 text-[11px] text-portal-muted">
                  {isAr ? 'أو' : 'OR'}
                </span>
                <div className="flex-grow border-t border-portal-border" />
              </div>

              <button
                type="button"
                disabled={ssoLoading || submitting}
                onClick={() => void handleFxboSso()}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-cta border border-copper-core/70 bg-portal-accentSurface text-xs font-bold text-portal-ink transition-colors hover:border-gold-cta disabled:opacity-50"
              >
                {ssoLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin text-gold-cta" />
                ) : (
                  <ShieldCheck className="h-4 w-4 text-gold-cta" />
                )}
                <span>
                  {isAr ? 'الدخول عبر حساب FXBackOffice' : 'Continue with FXBackOffice SSO'}
                </span>
              </button>

              <p className="pt-2 text-center text-xs text-portal-secondary">
                {isAr ? 'ليس لديك حساب؟' : "Don't have an account?"}{' '}
                <Link
                  href={`/${locale}/clients/register`}
                  className="font-bold text-gold-cta hover:underline"
                >
                  {isAr ? 'إنشاء حساب طالب جديد' : 'Create Student Account'}
                </Link>
              </p>
            </>
          ) : (
            <form onSubmit={handleMfaSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="client-mfa" className="block text-xs font-medium text-portal-secondary">
                  {useRecovery
                    ? isAr
                      ? 'رمز الاسترداد الاحتياطي'
                      : 'Recovery Code'
                    : isAr
                      ? 'رمز التحقق من التطبيق (6 أرقام)'
                      : 'Authenticator Code (6 digits)'}
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute inset-y-0 start-3 my-auto h-4 w-4 text-gold-cta" />
                  <input
                    id="client-mfa"
                    type="text"
                    required
                    dir="ltr"
                    inputMode={useRecovery ? 'text' : 'numeric'}
                    maxLength={useRecovery ? 32 : 8}
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    placeholder={useRecovery ? 'XXXX-XXXX' : '123456'}
                    className="h-11 w-full rounded-cta border border-gold-cta/60 bg-portal-input ps-10 pe-3.5 font-mono text-sm tracking-widest text-portal-ink focus:border-gold-cta focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || mfaCode.trim().length < 6}
                className="flex h-11 w-full items-center justify-center rounded-cta bg-gold-cta text-xs font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : isAr ? (
                  'تأكيد الرمز والمتابعة'
                ) : (
                  'Verify & Continue'
                )}
              </button>

              <div className="flex items-center justify-between text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setUseRecovery((v) => !v);
                    setMfaCode('');
                  }}
                  className="font-semibold text-gold-cta hover:underline"
                >
                  {useRecovery
                    ? isAr
                      ? 'استخدام تطبيق المصادقة'
                      : 'Use Authenticator Code'
                    : isAr
                      ? 'استخدام رمز استرداد'
                      : 'Use a Recovery Code'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setChallengeToken(null);
                    setMfaCode('');
                    setError(null);
                  }}
                  className="text-portal-muted hover:text-portal-ink"
                >
                  {isAr ? 'العودة' : 'Back'}
                </button>
              </div>
            </form>
          )}
        </div>
      </main>

      <footer className="relative mx-auto w-full max-w-5xl text-center text-[11px] text-portal-muted">
        <p>
          {isAr
            ? 'المحتوى تعليمي فقط ولا يُعد نصيحة استثمارية. جميع جلسات الفيديو محمية ومشفّرة.'
            : 'Educational content only — not financial advice. All video streams are encrypted and watermarked.'}
        </p>
      </footer>
    </div>
  );
}

export default function ClientLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-portal-bg">
          <Loader2 className="h-8 w-8 animate-spin text-gold-cta" />
        </div>
      }
    >
      <ClientLoginContent />
    </Suspense>
  );
}
