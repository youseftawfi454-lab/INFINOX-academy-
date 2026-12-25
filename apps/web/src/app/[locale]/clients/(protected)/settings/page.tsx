'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, usePathname, useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Globe,
  KeyRound,
  Laptop,
  Loader2,
  LogOut,
  Moon,
  Save,
  Settings,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { ProblemAlert, QrCodeCanvas } from '@/components/ui/StateBlocks';
import {
  ConfirmActionModal,
  PortalCardSkeleton,
} from '@/portals/shared/PortalLayoutPrimitives';
import { clientsApi } from '@/portals/clients/api';
import { useClientAuth } from '@/portals/clients/auth-context';
import type {
  ClientMfaSetupResponse,
  ClientProfileRecord,
} from '@/portals/clients/types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';
import { useTheme } from '@/lib/theme/theme-context';
import { isPasswordStrong } from '@/lib/security/safe-text';

export default function ClientSettingsPage() {
  const params = useParams<{ locale: string }>();
  const locale: SupportedLocale = params?.locale === 'en' ? 'en' : 'ar';
  const isAr = locale === 'ar';
  const router = useRouter();
  const pathname = usePathname();
  const { setLocale } = useLocale();
  const { isDark, setTheme } = useTheme();
  const { user, refreshSession, logout } = useClientAuth();

  const [profile, setProfile] = useState<ClientProfileRecord | null>(null);
  const [fullName, setFullName] = useState('');
  const [certMode, setCertMode] = useState<'FULL_NAME' | 'FIRST_NAME_INITIAL'>('FULL_NAME');
  const [loading, setLoading] = useState(true);

  // Password Change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // 2FA
  const [mfaSetup, setMfaSetup] = useState<ClientMfaSetupResponse | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [disablePassword, setDisablePassword] = useState('');
  const [disableCode, setDisableCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [mfaBusy, setMfaBusy] = useState(false);

  // Logout-all modal
  const [logoutAllOpen, setLogoutAllOpen] = useState(false);
  const [logoutAllBusy, setLogoutAllBusy] = useState(false);

  const [savingProfile, setSavingProfile] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    clientsApi
      .getMyProfile()
      .then((res) => {
        if (!active) return;
        setProfile(res);
        setFullName(res.fullName);
        setCertMode(res.certificateDisplayMode ?? 'FULL_NAME');
      })
      .catch((err) => {
        if (active) setError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await clientsApi.updateMyProfile({
        fullName: fullName.trim(),
        preferredLocale: locale,
        certificateDisplayMode: certMode,
      });
      setProfile(updated);
      await refreshSession();
      setNotice(isAr ? 'تم حفظ إعدادات الحساب والخصوصية.' : 'Profile and privacy settings saved.');
    } catch (err) {
      setError(err);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!isPasswordStrong(newPassword)) {
      setError(
        new Error(
          isAr
            ? 'كلمة المرور الجديدة يجب أن تتكون من 10 أحرف على الأقل وتحتوي على حرف كبير وصغير ورقم ورمز خاص.'
            : 'New password must be 10+ chars with uppercase, lowercase, number, and special character.',
        ),
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(new Error(isAr ? 'كلمتا المرور غير متطابقتين.' : 'Passwords do not match.'));
      return;
    }
    setSavingPassword(true);
    try {
      await clientsApi.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice(
        isAr
          ? 'تم تغيير كلمة المرور وإبطال الجلسات الأخرى بنجاح.'
          : 'Password changed and other sessions revoked.',
      );
    } catch (err) {
      setError(err);
    } finally {
      setSavingPassword(false);
    }
  };

  const handleStart2fa = async () => {
    setMfaBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await clientsApi.setup2fa();
      setMfaSetup(res);
    } catch (err) {
      setError(err);
    } finally {
      setMfaBusy(false);
    }
  };

  const handleEnable2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await clientsApi.enable2fa(totpCode.trim());
      setRecoveryCodes(res.recoveryCodes ?? []);
      setMfaSetup(null);
      setTotpCode('');
      setProfile((prev) => (prev ? { ...prev, mfaEnabled: true } : prev));
      await refreshSession();
      setNotice(
        isAr
          ? 'تم تفعيل المصادقة الثنائية (2FA) بنجاح. احتفظ برموز الاسترداد في مكان آمن.'
          : 'Two-factor authentication (2FA) enabled. Store recovery codes safely.',
      );
    } catch (err) {
      setError(err);
    } finally {
      setMfaBusy(false);
    }
  };

  const handleDisable2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaBusy(true);
    setError(null);
    setNotice(null);
    try {
      await clientsApi.disable2fa({
        currentPassword: disablePassword,
        code: disableCode.trim(),
      });
      setDisablePassword('');
      setDisableCode('');
      setProfile((prev) => (prev ? { ...prev, mfaEnabled: false } : prev));
      await refreshSession();
      setNotice(isAr ? 'تم إيقاف المصادقة الثنائية.' : 'Two-factor authentication disabled.');
    } catch (err) {
      setError(err);
    } finally {
      setMfaBusy(false);
    }
  };

  const handleLogoutAllClientSessions = async () => {
    setLogoutAllBusy(true);
    setError(null);
    try {
      await clientsApi.logoutAllClientSessions();
      await logout();
      router.replace(`/${locale}/clients/login`);
    } catch (err) {
      setError(err);
      setLogoutAllBusy(false);
    }
  };

  const handleThemeToggle = async (next: 'DARK' | 'LIGHT') => {
    setTheme(next);
    try {
      await clientsApi.updateMyTheme(next);
    } catch {
      // Cookie/localStorage already updated cleanly.
    }
  };

  const handleLocaleSwitch = (nextLocale: SupportedLocale) => {
    setLocale(nextLocale);
    if (pathname?.startsWith(`/${locale}`)) {
      router.push(pathname.replace(new RegExp(`^/${locale}(?=/|$)`), `/${nextLocale}`));
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-portal-ink">
          <Settings className="h-6 w-6 text-gold-cta" />
          <span>{isAr ? 'إعدادات الحساب والأمان' : 'Account Settings & Security'}</span>
        </h1>
        <p className="text-xs text-portal-secondary">
          {isAr
            ? 'إدارة الملف الشخصي، خصوصية الشهادات، كلمة المرور، المصادقة الثنائية (2FA)، وجلسات بوابة الطلاب فقط.'
            : 'Manage profile preferences, certificate privacy, password, 2FA, and active Student Portal sessions.'}
        </p>
      </div>

      <ProblemAlert error={error} />

      {notice ? (
        <div className="flex items-center gap-2 rounded-card border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs text-emerald-400">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      {loading ? (
        <PortalCardSkeleton rows={5} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Profile & Certificate Privacy */}
          <form
            onSubmit={(e) => {
              void handleSaveProfile(e);
            }}
            className="rounded-card border border-portal-border bg-portal-card p-6 space-y-4"
          >
            <h2 className="text-base font-bold text-portal-ink">
              {isAr ? 'البيانات الشخصية وخصوصية الشهادة' : 'Profile & Certificate Privacy'}
            </h2>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-portal-secondary">
                {isAr ? 'الاسم الكامل' : 'Full Name'}
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={160}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-portal-secondary">
                {isAr ? 'البريد الإلكتروني (للقراءة فقط)' : 'Email (read-only)'}
              </label>
              <input
                type="email"
                dir="ltr"
                readOnly
                value={profile?.email ?? user?.email ?? ''}
                className="h-10 w-full rounded-cta border border-portal-border bg-portal-elevated px-3 font-mono text-xs text-portal-muted"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-portal-secondary">
                {isAr ? 'عرض الاسم في صفحة التحقق من الشهادات' : 'Public Certificate Name Display'}
              </label>
              <select
                value={certMode}
                onChange={(e) =>
                  setCertMode(e.target.value as 'FULL_NAME' | 'FIRST_NAME_INITIAL')
                }
                className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
              >
                <option value="FULL_NAME">{isAr ? 'الاسم الكامل' : 'Full Name'}</option>
                <option value="FIRST_NAME_INITIAL">
                  {isAr ? 'الاسم الأول + الحرف الأول من العائلة' : 'First Name + Last Initial'}
                </option>
              </select>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex h-10 items-center gap-2 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
            >
              {savingProfile ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span>{isAr ? 'حفظ التغييرات' : 'Save Changes'}</span>
            </button>
          </form>

          {/* Language & Theme Preferences */}
          <div className="rounded-card border border-portal-border bg-portal-card p-6 space-y-5">
            <h2 className="text-base font-bold text-portal-ink">
              {isAr ? 'اللغة والمظهر' : 'Language & Appearance'}
            </h2>

            <div className="space-y-2">
              <p className="flex items-center gap-1.5 text-xs font-medium text-portal-secondary">
                <Globe className="h-3.5 w-3.5 text-gold-cta" />
                <span>{isAr ? 'لغة البوابة' : 'Portal Language'}</span>
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleLocaleSwitch('ar')}
                  className={`rounded-cta border px-4 py-2 text-xs font-bold ${
                    locale === 'ar'
                      ? 'border-gold-cta bg-gold-cta text-ink-onGold'
                      : 'border-portal-border bg-portal-elevated text-portal-ink'
                  }`}
                >
                  العربية (RTL)
                </button>
                <button
                  type="button"
                  onClick={() => handleLocaleSwitch('en')}
                  className={`rounded-cta border px-4 py-2 text-xs font-bold ${
                    locale === 'en'
                      ? 'border-gold-cta bg-gold-cta text-ink-onGold'
                      : 'border-portal-border bg-portal-elevated text-portal-ink'
                  }`}
                >
                  English (LTR)
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-portal-secondary">
                {isAr ? 'سمة العرض' : 'Color Theme'}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void handleThemeToggle('DARK');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-cta border px-4 py-2 text-xs font-bold ${
                    isDark
                      ? 'border-gold-cta bg-gold-cta text-ink-onGold'
                      : 'border-portal-border bg-portal-elevated text-portal-ink'
                  }`}
                >
                  <Moon className="h-3.5 w-3.5" />
                  <span>{isAr ? 'الوضع الداكن' : 'Dark Mode'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void handleThemeToggle('LIGHT');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-cta border px-4 py-2 text-xs font-bold ${
                    !isDark
                      ? 'border-gold-cta bg-gold-cta text-ink-onGold'
                      : 'border-portal-border bg-portal-elevated text-portal-ink'
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" />
                  <span>{isAr ? 'الوضع الفاتح' : 'Light Mode'}</span>
                </button>
              </div>
            </div>

            {/* Active CLIENTS Portal Sessions */}
            <div className="border-t border-portal-border pt-4 space-y-3">
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-portal-ink">
                <Laptop className="h-4 w-4 text-copper-amber" />
                <span>{isAr ? 'جلسات بوابة الطلاب' : 'Student Portal Sessions'}</span>
              </h3>
              <p className="text-xs text-portal-secondary leading-relaxed">
                {isAr
                  ? 'يمكنك إبطال جميع جلسات الدخول النشطة الخاصة ببوابة الطلاب فقط، أو إدارة أجهزة تشغيل الفيديو النشطة بشكل منفصل.'
                  : 'Revoke all active Student Portal sessions, or manage active encrypted video playback devices individually.'}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setLogoutAllOpen(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-copper-glow/60 bg-portal-accentSurface px-4 text-xs font-bold text-portal-accentInk hover:bg-copper-core hover:text-white"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{isAr ? 'إبطال جميع جلسات بوابة الطلاب' : 'Sign Out All Student Sessions'}</span>
                </button>
                <Link
                  href={`/${locale}/clients/devices`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-portal-border px-4 text-xs font-semibold text-portal-ink hover:border-copper-core"
                >
                  <Laptop className="h-3.5 w-3.5" />
                  <span>{isAr ? 'أجهزة تشغيل الفيديو' : 'Video Devices'}</span>
                </Link>
              </div>
            </div>
          </div>

          {/* Change Password */}
          <form
            onSubmit={(e) => {
              void handleChangePassword(e);
            }}
            className="rounded-card border border-portal-border bg-portal-card p-6 space-y-4"
          >
            <h2 className="flex items-center gap-2 text-base font-bold text-portal-ink">
              <KeyRound className="h-4 w-4 text-gold-cta" />
              <span>{isAr ? 'تغيير كلمة المرور' : 'Change Password'}</span>
            </h2>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-portal-secondary">
                {isAr ? 'كلمة المرور الحالية' : 'Current Password'}
              </label>
              <input
                type="password"
                dir="ltr"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-portal-secondary">
                {isAr ? 'كلمة المرور الجديدة' : 'New Password'}
              </label>
              <input
                type="password"
                dir="ltr"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-portal-secondary">
                {isAr ? 'تأكيد كلمة المرور الجديدة' : 'Confirm New Password'}
              </label>
              <input
                type="password"
                dir="ltr"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={savingPassword}
              className="inline-flex h-10 items-center gap-2 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
            >
              {savingPassword ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
              <span>{isAr ? 'تحديث كلمة المرور' : 'Update Password'}</span>
            </button>
          </form>

          {/* 2FA TOTP Management */}
          <div className="rounded-card border border-portal-border bg-portal-card p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-portal-ink">
                <ShieldCheck className="h-4 w-4 text-gold-cta" />
                <span>{isAr ? 'المصادقة الثنائية (2FA TOTP)' : 'Two-Factor Authentication (2FA)'}</span>
              </h2>
              <span
                className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                  profile?.mfaEnabled
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-portal-elevated text-portal-muted'
                }`}
              >
                {profile?.mfaEnabled ? (isAr ? 'مفعّلة' : 'ENABLED') : isAr ? 'غير مفعّلة' : 'DISABLED'}
              </span>
            </div>

            {recoveryCodes.length > 0 ? (
              <div className="rounded-lg border border-gold-cta/60 bg-portal-accentSurface p-4 space-y-2">
                <p className="text-xs font-bold text-gold-cta">
                  {isAr
                    ? 'رموز الاسترداد (تُعرض مرة واحدة فقط):'
                    : 'Recovery Codes (shown once):'}
                </p>
                <div className="grid grid-cols-2 gap-1.5 font-mono text-xs text-portal-ink" dir="ltr">
                  {recoveryCodes.map((code) => (
                    <span key={code} className="rounded border border-portal-border bg-portal-card px-2 py-1 text-center">
                      {code}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {!profile?.mfaEnabled ? (
              mfaSetup ? (
                <form
                  onSubmit={(e) => {
                    void handleEnable2fa(e);
                  }}
                  className="space-y-4"
                >
                  <div className="flex flex-col items-center gap-3 rounded-lg border border-portal-border bg-white p-4">
                    <QrCodeCanvas value={mfaSetup.otpauthUrl} size={172} alt="2FA QR Code" />
                    {mfaSetup.manualKey ? (
                      <p dir="ltr" className="font-mono text-xs text-black select-all">
                        {mfaSetup.manualKey}
                      </p>
                    ) : null}
                  </div>
                  <input
                    type="text"
                    dir="ltr"
                    required
                    maxLength={6}
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="123456"
                    className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 text-center font-mono text-sm tracking-widest text-portal-ink focus:border-gold-cta focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={mfaBusy || totpCode.length !== 6}
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-cta bg-gold-cta text-xs font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
                  >
                    {mfaBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                    <span>{isAr ? 'تأكيد وتفعيل 2FA' : 'Verify & Enable 2FA'}</span>
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  disabled={mfaBusy}
                  onClick={() => {
                    void handleStart2fa();
                  }}
                  className="inline-flex h-10 items-center gap-2 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold hover:bg-gold-hover disabled:opacity-50"
                >
                  {mfaBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                  <span>{isAr ? 'إعداد المصادقة الثنائية (QR)' : 'Setup 2FA (QR Code)'}</span>
                </button>
              )
            ) : (
              <form
                onSubmit={(e) => {
                  void handleDisable2fa(e);
                }}
                className="space-y-3"
              >
                <p className="text-xs text-portal-secondary">
                  {isAr
                    ? 'لإيقاف المصادقة الثنائية أدخل كلمة المرور الحالية ورمز TOTP المكوّن من 6 أرقام:'
                    : 'To disable 2FA, confirm your current password and a 6-digit TOTP code:'}
                </p>
                <input
                  type="password"
                  dir="ltr"
                  required
                  value={disablePassword}
                  onChange={(e) => setDisablePassword(e.target.value)}
                  placeholder={isAr ? 'كلمة المرور الحالية' : 'Current Password'}
                  className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                />
                <input
                  type="text"
                  dir="ltr"
                  required
                  maxLength={6}
                  value={disableCode}
                  onChange={(e) => setDisableCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="123456"
                  className="h-10 w-full rounded-cta border border-portal-border bg-portal-input px-3 font-mono text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={mfaBusy || disableCode.length !== 6}
                  className="inline-flex h-10 items-center gap-2 rounded-cta border border-copper-glow/60 bg-portal-accentSurface px-4 text-xs font-bold text-portal-accentInk hover:bg-copper-core hover:text-white disabled:opacity-50"
                >
                  {mfaBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  <span>{isAr ? 'إيقاف المصادقة الثنائية' : 'Disable 2FA'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      <ConfirmActionModal
        open={logoutAllOpen}
        title={isAr ? 'إبطال جميع جلسات بوابة الطلاب' : 'Revoke All Student Sessions'}
        description={
          isAr
            ? 'سيتم إنهاء جميع جلسات الدخول النشطة الخاصة ببوابة الطلاب على كافة الأجهزة (دون التأثير على أي بوابات أخرى).'
            : 'All active Student Portal sessions across all devices will be revoked immediately.'
        }
        confirmLabel={isAr ? 'تأكيد تسجيل الخروج للجميع' : 'Sign Out All'}
        busy={logoutAllBusy}
        danger
        onCancel={() => setLogoutAllOpen(false)}
        onConfirm={() => {
          void handleLogoutAllClientSessions();
        }}
      />
    </div>
  );
}
