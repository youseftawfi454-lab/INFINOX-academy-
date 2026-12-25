'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, usePathname, useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Globe,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';
import { InfinoxWordmark } from '@/components/layout/FloatingHeader';
import { ProblemAlert } from '@/components/ui/StateBlocks';
import { PortalThemeToggle } from '@/portals/shared/PortalThemeToggle';
import { clientsApi } from '@/portals/clients/api';
import { useClientAuth } from '@/portals/clients/auth-context';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { useTheme } from '@/lib/theme/theme-context';
import { isPasswordStrong, isSafeHttpUrl } from '@/lib/security/safe-text';

export default function ClientRegisterPage() {
  const params = useParams<{ locale: string }>();
  const locale: SupportedLocale = params?.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';
  const router = useRouter();
  const pathname = usePathname();
  const { setLocale } = useLocale();
  const { isDark } = useTheme();
  const { register } = useClientAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [certMode, setCertMode] = useState<'FULL_NAME' | 'FIRST_NAME_INITIAL'>('FULL_NAME');
  const [openFxboDemo, setOpenFxboDemo] = useState(false);
  const [fxboAccountType, setFxboAccountType] = useState<'DEMO' | 'LIVE'>('DEMO');
  const [acceptedRiskNotice, setAcceptedRiskNotice] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const handleToggleLocale = () => {
    const nextLocale: SupportedLocale = locale === 'ar' ? 'en' : 'ar';
    setLocale(nextLocale);
    if (pathname?.startsWith(`/${locale}`)) {
      router.push(pathname.replace(new RegExp(`^/${locale}(?=/|$)`), `/${nextLocale}`));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (fullName.trim().length < 2) {
      setError(
        new Error(
          isAr ? 'يرجى إدخال الاسم الكامل (حرفان على الأقل).' : 'Please enter your full name.',
        ),
      );
      return;
    }

    if (!isPasswordStrong(password)) {
      setError(
        new Error(
          isAr
            ? 'يجب أن تتكون كلمة المرور من 10 أحرف على الأقل وتشمل حرفاً كبيراً وحرفاً صغيراً ورقماً ورمزاً خاصاً.'
            : 'Password must be at least 10 characters with uppercase, lowercase, number, and symbol.',
        ),
      );
      return;
    }

    if (password !== confirmPassword) {
      setError(
        new Error(isAr ? 'كلمتا المرور غير متطابقتين.' : 'Passwords do not match.'),
      );
      return;
    }

    if (!acceptedRiskNotice) {
      setError(
        new Error(
          isAr
            ? 'يرجى الموافقة على إقرار أن المحتوى تعليمي فقط.'
            : 'Please acknowledge the educational disclaimer.',
        ),
      );
      return;
    }

    setSubmitting(true);
    try {
      await register({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
        preferredLocale: locale,
        certificateDisplayMode: certMode,
      });

      if (openFxboDemo) {
        try {
          const opened = await clientsApi.openFxboAccount({
            accountType: fxboAccountType,
            tradingAccountType: fxboAccountType === 'LIVE' ? 'STP' : 'DEMO',
            locale,
          });
          if (opened.redirectUrl && isSafeHttpUrl(opened.redirectUrl)) {
            window.location.assign(opened.redirectUrl);
            return;
          }
        } catch {
          // Account created successfully in Academy; FXBO link can be retried inside portal.
        }
      }

      router.replace(`/${locale}/clients`);
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col justify-between bg-portal-bg px-4 py-8 text-portal-ink">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-24 start-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-copper-core/20 blur-3xl" />
      </div>

      <header className="relative mx-auto flex w-full max-w-5xl items-center justify-between gap-3">
        <Link href={`/${locale}`}>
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

      <main className="relative mx-auto my-8 w-full max-w-lg">
        <div className="rounded-card border border-portal-border bg-portal-card p-6 sm:p-8 shadow-2xl space-y-5">
          <div className="space-y-1.5 text-center">
            <span className="inline-flex items-center gap-1.5 rounded border border-copper-core/40 bg-portal-accentSurface px-2.5 py-0.5 text-[10px] font-bold text-portal-accentInk">
              <ShieldCheck className="h-3.5 w-3.5 text-gold-cta" />
              <span>{isAr ? 'تسجيل طالب جديد' : 'NEW STUDENT ACCOUNT'}</span>
            </span>
            <h1 className="text-xl font-bold text-portal-ink pt-1">
              {isAr ? 'انضم إلى أكاديمية INFINOX التعليمية' : 'Join INFINOX Trading Academy'}
            </h1>
            <p className="text-xs text-portal-secondary">
              {isAr
                ? 'ابدأ مجاناً بالمستوى التأسيسي مع خيار فتح أو ربط حساب تداول عبر FXBackOffice.'
                : 'Start free with foundational courses and optionally open or link an FXBackOffice trading account.'}
            </p>
          </div>

          <ProblemAlert error={error} />

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="reg-fullname" className="block text-xs font-medium text-portal-secondary">
                {isAr ? 'الاسم الكامل' : 'Full Name'}
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute inset-y-0 start-3 my-auto h-4 w-4 text-portal-muted" />
                <input
                  id="reg-fullname"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={isAr ? 'أحمد العلي' : 'Ahmad Al-Ali'}
                  className="h-11 w-full rounded-cta border border-portal-border bg-portal-input ps-10 pe-3.5 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reg-email" className="block text-xs font-medium text-portal-secondary">
                {isAr ? 'البريد الإلكتروني' : 'Email Address'}
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute inset-y-0 start-3 my-auto h-4 w-4 text-portal-muted" />
                <input
                  id="reg-email"
                  type="email"
                  required
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="h-11 w-full rounded-cta border border-portal-border bg-portal-input ps-10 pe-3.5 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="reg-pass" className="block text-xs font-medium text-portal-secondary">
                  {isAr ? 'كلمة المرور' : 'Password'}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute inset-y-0 start-3 my-auto h-4 w-4 text-portal-muted" />
                  <input
                    id="reg-pass"
                    type="password"
                    required
                    dir="ltr"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 10 chars"
                    className="h-11 w-full rounded-cta border border-portal-border bg-portal-input ps-10 pe-3.5 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-confirm" className="block text-xs font-medium text-portal-secondary">
                  {isAr ? 'تأكيد كلمة المرور' : 'Confirm Password'}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute inset-y-0 start-3 my-auto h-4 w-4 text-portal-muted" />
                  <input
                    id="reg-confirm"
                    type="password"
                    required
                    dir="ltr"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••••"
                    className="h-11 w-full rounded-cta border border-portal-border bg-portal-input ps-10 pe-3.5 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reg-cert-mode" className="block text-xs font-medium text-portal-secondary">
                {isAr ? 'عرض الاسم في صفحة التحقق من الشهادة' : 'Certificate Verification Privacy'}
              </label>
              <select
                id="reg-cert-mode"
                value={certMode}
                onChange={(e) => setCertMode(e.target.value as 'FULL_NAME' | 'FIRST_NAME_INITIAL')}
                className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
              >
                <option value="FULL_NAME">
                  {isAr ? 'الاسم الكامل (الافتراضي)' : 'Full Name (Default)'}
                </option>
                <option value="FIRST_NAME_INITIAL">
                  {isAr ? 'الاسم الأول + الحرف الأول من العائلة' : 'First Name + Last Initial'}
                </option>
              </select>
            </div>

            <div className="rounded-lg border border-copper-core/40 bg-portal-elevated p-3.5 space-y-2.5">
              <label className="flex items-start gap-2.5 text-xs text-portal-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={openFxboDemo}
                  onChange={(e) => setOpenFxboDemo(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#F5C400]"
                />
                <span>
                  {isAr
                    ? 'أرغب أيضاً في فتح/ربط حساب تداول عبر FXBackOffice لترقية صلاحياتي التعليمية.'
                    : 'I also want to open or link a trading account via FXBackOffice to unlock higher learning tiers.'}
                </span>
              </label>
              {openFxboDemo ? (
                <div className="flex items-center gap-3 ps-6 text-xs">
                  <button
                    type="button"
                    onClick={() => setFxboAccountType('DEMO')}
                    className={`inline-flex items-center gap-1 rounded border px-3 py-1 font-semibold ${
                      fxboAccountType === 'DEMO'
                        ? 'border-gold-cta bg-gold-cta/15 text-gold-cta'
                        : 'border-portal-border text-portal-muted'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{isAr ? 'حساب تجريبي DEMO' : 'Demo Account'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFxboAccountType('LIVE')}
                    className={`inline-flex items-center gap-1 rounded border px-3 py-1 font-semibold ${
                      fxboAccountType === 'LIVE'
                        ? 'border-gold-cta bg-gold-cta/15 text-gold-cta'
                        : 'border-portal-border text-portal-muted'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{isAr ? 'حساب حقيقي LIVE' : 'Live Account'}</span>
                  </button>
                </div>
              ) : null}
            </div>

            <label className="flex items-start gap-2.5 text-[11px] text-portal-secondary cursor-pointer">
              <input
                type="checkbox"
                checked={acceptedRiskNotice}
                onChange={(e) => setAcceptedRiskNotice(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#F5C400]"
              />
              <span>
                {isAr
                  ? 'أقرّ بأن جميع الدورات والجلسات والمواد التعليمية هي لأغراض تعليمية فقط ولا تشكّل نصيحة استثمارية.'
                  : 'I acknowledge that all academy courses, sessions, and materials are strictly for educational purposes.'}
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="flex h-11 w-full items-center justify-center rounded-cta bg-gold-cta text-xs font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isAr ? (
                'إنشاء الحساب والدخول للأكاديمية'
              ) : (
                'Create Account & Enter Academy'
              )}
            </button>
          </form>

          <p className="text-center text-xs text-portal-secondary">
            {isAr ? 'لديك حساب بالفعل؟' : 'Already have an account?'}{' '}
            <Link
              href={`/${locale}/clients/login`}
              className="font-bold text-gold-cta hover:underline"
            >
              {isAr ? 'تسجيل الدخول' : 'Sign In'}
            </Link>
          </p>
        </div>
      </main>

      <footer className="relative mx-auto w-full max-w-5xl text-center text-[11px] text-portal-muted">
        <p>
          {isAr
            ? 'لا تقوم الأكاديمية بتخزين كلمات مرور التداول أو مستندات KYC الحساسة مطلقاً.'
            : 'The academy never stores trading passwords or sensitive KYC documents.'}
        </p>
      </footer>
    </div>
  );
}
