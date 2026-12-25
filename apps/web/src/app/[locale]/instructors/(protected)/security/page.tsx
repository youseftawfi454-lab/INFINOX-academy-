'use client';

import React, { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { instructorsApi } from '@/portals/instructors/api';
import type {
  InstructorContractSummaryRecord,
  InstructorProfileRecord,
} from '@/portals/instructors/types';
import { useInstructorAuth } from '@/portals/instructors/auth-context';
import {
  ActionButton,
  StatusBadge,
  PortalCard,
  PortalInput,
  PortalModal,
  QrCodeCanvas,
} from '@/components/ui/StateBlocks';
import {
  UserCog,
  ShieldCheck,
  KeyRound,
  FileCheck,
  Laptop,
  CheckCircle2,
  Moon,
  Sun,
  Globe,
  LogOut,
} from 'lucide-react';
import { useLocale } from '@/lib/i18n/locale-context';
import { useTheme } from '@/lib/theme/theme-context';

export default function InstructorSecurityPage() {
  const { locale, setLocale } = useLocale();
  const { theme, toggleTheme } = useTheme();
  const router = useRouter();
  const auth = useInstructorAuth();

  const [profile, setProfile] = useState<InstructorProfileRecord | null>(null);
  const [contract, setContract] = useState<InstructorContractSummaryRecord | null>(null);
  const [confirmLogoutAll, setConfirmLogoutAll] = useState(false);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Profile Edit State
  const [specialtyAr, setSpecialtyAr] = useState('');
  const [specialtyEn, setSpecialtyEn] = useState('');
  const [bioAr, setBioAr] = useState('');
  const [bioEn, setBioEn] = useState('');
  const [isPendingProfile, startProfileTransition] = useTransition();

  // Password Change State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isPendingPassword, startPasswordTransition] = useTransition();

  // 2FA Setup State
  const [mfaSetupModalOpen, setMfaSetupModalOpen] = useState(false);
  const [mfaSecretData, setMfaSecretData] = useState<{
    secret: string;
    otpauthUrl: string;
  } | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [isPendingMfa, startMfaTransition] = useTransition();

  const fetchSecurityData = () => {
    Promise.all([
      instructorsApi.getProfile(),
      instructorsApi.getContractSummary(),
    ])
      .then(([p, c]) => {
        if (p) {
          setProfile(p);
          setSpecialtyAr(p.specialtyAr || '');
          setSpecialtyEn(p.specialtyEn || '');
          setBioAr(p.bioAr || '');
          setBioEn(p.bioEn || '');
        }
        if (c) setContract(c);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'فشل تحميل بيانات الأمان والملف الشخصي.');
      });
  };

  useEffect(() => {
    fetchSecurityData();
  }, []);

  const handleUpdateProfile = (e: React.FormEvent) => {
    e.preventDefault();
    startProfileTransition(async () => {
      try {
        await instructorsApi.updateProfile({
          specialtyAr: specialtyAr.trim(),
          specialtyEn: specialtyEn.trim(),
          bioAr: bioAr.trim(),
          bioEn: bioEn.trim(),
        });
        setSuccessMessage('تم تحديث الملف التعريفي والنبذة الأكاديمية بنجاح.');
        fetchSecurityData();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'فشل تحديث الملف الشخصي.');
      }
    });
  };

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      setError('كلمة المرور الجديدة يجب أن تكون 8 أحرف على الأقل.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('كلمة المرور الجديدة غير متطابقة مع تأكيد كلمة المرور.');
      return;
    }

    startPasswordTransition(async () => {
      try {
        await instructorsApi.changeOwnPassword({
          currentPassword,
          newPassword,
        });
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setSuccessMessage('تم تغيير كلمة المرور بنجاح. يرجى استخدامها في تسجيل الدخول القادم.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'فشل تغيير كلمة المرور.');
      }
    });
  };

  const handleStart2faSetup = () => {
    startMfaTransition(async () => {
      try {
        const res = await instructorsApi.setup2fa();
        setMfaSecretData({
          secret: res.secret,
          otpauthUrl: res.otpauthUrl,
        });
        setMfaSetupModalOpen(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'فشل بدء إعداد المصادقة الثنائية.');
      }
    });
  };

  const handleConfirm2fa = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaCode.trim() || mfaCode.trim().length !== 6) {
      setError('يرجى إدخال رمز التحقق المكون من 6 أرقام.');
      return;
    }

    startMfaTransition(async () => {
      try {
        const res = await instructorsApi.enable2fa(mfaCode.trim());
        setRecoveryCodes(res.recoveryCodes || []);
        setSuccessMessage('تم تفعيل المصادقة الثنائية (2FA) بنجاح لحماية حساب المحاضر.');
        void auth.refreshSession();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'رمز المصادقة غير صحيح أو انتهت صلاحيته.');
      }
    });
  };

  const handleLogoutAllSessions = async () => {
    setError(null);
    setLoggingOutAll(true);
    try {
      await auth.logoutAll();
      router.replace(`/${locale}/instructors/login`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'فشل إنهاء جميع الجلسات النشطة.');
      setLoggingOutAll(false);
    }
  };

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-portal-text flex items-center gap-2">
            <UserCog className="w-6 h-6 text-amber-500" />
            أمان الحساب والملف التعريفي (Security & Profile)
          </h1>
          <p className="text-sm text-portal-muted mt-1">
            إدارة بيانات الملف الأكاديمي، تعيين كلمة المرور، تفعيل المصادقة الثنائية (2FA)، مراقبة الجلسات، واستعراض العقد الأكاديمي.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-xs font-bold text-red-400">
            إغلاق
          </button>
        </div>
      )}

      {successMessage && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-sm flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> {successMessage}
          </span>
          <button onClick={() => setSuccessMessage(null)} className="text-xs font-bold text-emerald-400">
            إغلاق
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Profile Editor Card */}
        <PortalCard className="p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-portal-border pb-3">
            <h2 className="text-base font-bold text-portal-text flex items-center gap-2">
              <UserCog className="w-5 h-5 text-amber-500" />
              البيانات الأكاديمية والنبذة التعريفية
            </h2>
          </div>

          <form onSubmit={handleUpdateProfile} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-portal-muted mb-1">
                  الاسم الكامل (إداري معتمد)
                </label>
                <PortalInput
                  disabled
                  value={profile?.user?.fullName || auth.user?.fullName || 'محاضر الأكاديمية'}
                  className="bg-portal-elevated opacity-75 cursor-not-allowed"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-portal-muted mb-1">
                  الرقم الأكاديمي (Academy ID)
                </label>
                <PortalInput
                  disabled
                  value={profile?.user?.academyId || auth.user?.academyId || 'INFX-INST-000'}
                  className="bg-portal-elevated opacity-75 cursor-not-allowed ltr-code"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-portal-muted mb-1">
                  التخصص الأكاديمي (عربي)
                </label>
                <PortalInput
                  required
                  value={specialtyAr}
                  onChange={(e) => setSpecialtyAr(e.target.value)}
                  placeholder="مثال: خبير التحليل الحجمي والموجي"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-portal-muted mb-1">
                  التخصص الأكاديمي (إنجليزي)
                </label>
                <PortalInput
                  required
                  value={specialtyEn}
                  onChange={(e) => setSpecialtyEn(e.target.value)}
                  placeholder="Volume Profile & Elliott Wave Specialist"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">
                النبذة التعريفية للطلاب (عربي)
              </label>
              <textarea
                rows={3}
                value={bioAr}
                onChange={(e) => setBioAr(e.target.value)}
                placeholder="اكتب نبذة عن خبراتك في الأسواق المالية..."
                className="w-full resize-none rounded-lg border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink focus:border-gold-cta focus:outline-none leading-relaxed"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-portal-muted mb-1">
                النبذة التعريفية للطلاب (إنجليزي)
              </label>
              <textarea
                rows={3}
                value={bioEn}
                onChange={(e) => setBioEn(e.target.value)}
                placeholder="Professional trading bio in English..."
                className="w-full resize-none rounded-lg border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink focus:border-gold-cta focus:outline-none leading-relaxed ltr-code"
              />
            </div>

            <div className="flex justify-end pt-2">
              <ActionButton variant="gold" type="submit" disabled={isPendingProfile}>
                {isPendingProfile ? 'جاري الحفظ...' : 'حفظ تعديلات الملف'}
              </ActionButton>
            </div>
          </form>
        </PortalCard>

        {/* 2. Password & 2FA Card */}
        <div className="space-y-6">
          {/* Change Password */}
          <PortalCard className="p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-portal-border pb-3">
              <h2 className="text-base font-bold text-portal-text flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-amber-500" />
                تغيير كلمة المرور
              </h2>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-portal-muted mb-1">
                  كلمة المرور الحالية
                </label>
                <PortalInput
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••"
                  className="ltr-code"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-portal-muted mb-1">
                    كلمة المرور الجديدة
                  </label>
                  <PortalInput
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="8 أحرف كحد أدنى"
                    className="ltr-code"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-portal-muted mb-1">
                    تأكيد كلمة المرور الجديدة
                  </label>
                  <PortalInput
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="أعد إدخال كلمة المرور"
                    className="ltr-code"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <ActionButton variant="gold" type="submit" disabled={isPendingPassword}>
                  {isPendingPassword ? 'جاري التحديث...' : 'تحديث كلمة المرور'}
                </ActionButton>
              </div>
            </form>
          </PortalCard>

          {/* 2FA Card */}
          <PortalCard className="p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-portal-border pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-amber-500" />
                <h2 className="text-base font-bold text-portal-text">
                  المصادقة الثنائية (2FA / TOTP)
                </h2>
              </div>
              <StatusBadge
                status={auth.user?.mfaEnabled ? 'ACTIVE' : 'SUSPENDED'}
                label={auth.user?.mfaEnabled ? 'مفعلة' : 'غير مفعلة'}
              />
            </div>

            <p className="text-xs text-portal-muted leading-relaxed">
              المصادقة الثنائية تضيف طبقة حماية إلزامية لحسابك تتطلب إدخال رمز ديناميكي من تطبيق Authenticator (مثل Google Authenticator أو 1Password) عند تسجيل الدخول من جهاز جديد.
            </p>

            <div className="flex justify-end pt-2">
              <ActionButton
                variant="gold"
                onClick={handleStart2faSetup}
                disabled={isPendingMfa}
              >
                {auth.user?.mfaEnabled ? 'إعادة ضبط أو استبدال 2FA' : 'تفعيل المصادقة الثنائية الآن'}
              </ActionButton>
            </div>
          </PortalCard>
        </div>
      </div>

      {/* 3. Read-Only Contract Summary Card */}
      <PortalCard className="p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-portal-border pb-3">
          <div className="flex items-center gap-2">
            <FileCheck className="w-5 h-5 text-amber-500" />
            <h2 className="text-base font-bold text-portal-text">
              ملخص عقد المحاضر الأكاديمي (Instructor Contract Summary)
            </h2>
          </div>
          {contract && (
            <StatusBadge
              status={contract.isActive ? 'ACTIVE' : 'ARCHIVED'}
              label={contract.isActive ? 'عقد ساري ومعتمد' : 'منتهي'}
            />
          )}
        </div>

        {contract ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-3.5 rounded-lg bg-portal-card border border-portal-border space-y-1">
              <span className="text-[11px] text-portal-muted font-medium">مسمى العقد</span>
              <p className="text-xs font-bold text-portal-text">{contract.contractTitle}</p>
            </div>
            <div className="p-3.5 rounded-lg bg-portal-card border border-portal-border space-y-1">
              <span className="text-[11px] text-portal-muted font-medium">نسبة حصة الأرباح</span>
              <p className="text-base font-extrabold text-amber-400 ltr-code">
                {contract.revenueSharePct}%
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-portal-card border border-portal-border space-y-1">
              <span className="text-[11px] text-portal-muted font-medium">المكافأة الثابتة الشهرية</span>
              <p className="text-base font-extrabold text-emerald-400 ltr-code">
                ${contract.fixedRetainerUsd} USD
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-portal-card border border-portal-border space-y-1">
              <span className="text-[11px] text-portal-muted font-medium">سريان العقد</span>
              <p className="text-xs font-bold text-portal-text ltr-code">
                {new Date(contract.effectiveFrom).toLocaleDateString('en-US')}
                {contract.effectiveTo
                  ? ` → ${new Date(contract.effectiveTo).toLocaleDateString('en-US')}`
                  : ' (دائم)'}
              </p>
            </div>
          </div>
        ) : (
          <div className="py-6 text-center text-xs text-portal-muted">
            العقد مسجل في النظام الإداري للأكاديمية وتفاصيل الحصص تُعرض للمحاضر المعتمد.
          </div>
        )}

        {contract?.termsNotes && (
          <div className="p-3 rounded-lg bg-portal-accentSurface border border-portal-border text-xs text-portal-muted">
            <strong className="text-portal-text block mb-1">ملاحظات وشروط الاتفاقية:</strong>
            {contract.termsNotes}
          </div>
        )}
      </PortalCard>

      {/* 4. Portal-Scoped Sessions Revocation (Instructors Portal Isolated) */}
      <PortalCard className="p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-portal-border pb-3">
          <div className="flex items-center gap-2">
            <Laptop className="w-5 h-5 text-amber-500" />
            <h2 className="text-base font-bold text-portal-text">
              جلسات بوابة المحاضرين النشطة (Active Portal Sessions)
            </h2>
          </div>
          <span dir="ltr" className="font-mono text-xs text-portal-muted">
            INSTRUCTORS
          </span>
        </div>

        <p className="text-xs text-portal-muted leading-relaxed">
          لأغراض الأمان وعزل البوابات، يتم إبطال جميع جلساتك النشطة على بوابة المحاضرين دفعةً واحدة عبر نقطة النهاية المعزولة. كما يؤدي تغيير كلمة المرور تلقائياً إلى إنهاء الجلسات الأخرى.
        </p>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
          {confirmLogoutAll ? (
            <>
              <span className="text-xs text-amber-400">
                سيتم تسجيل خروجك من جميع الأجهزة المتصلة ببوابة المحاضرين. هل تريد المتابعة؟
              </span>
              <ActionButton
                variant="secondary"
                onClick={() => setConfirmLogoutAll(false)}
                disabled={loggingOutAll}
              >
                إلغاء
              </ActionButton>
              <button
                type="button"
                disabled={loggingOutAll}
                onClick={() => void handleLogoutAllSessions()}
                className="inline-flex items-center gap-1.5 rounded-cta bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
              >
                <LogOut className="w-3.5 h-3.5" />
                {loggingOutAll ? 'جاري الإنهاء...' : 'تأكيد إنهاء جميع الجلسات'}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmLogoutAll(true)}
              className="inline-flex items-center gap-1.5 rounded-cta border border-red-500/40 bg-red-500/10 px-4 py-2 text-xs font-bold text-red-400 hover:bg-red-500/20 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              إنهاء جميع الجلسات النشطة (INSTRUCTORS)
            </button>
          )}
        </div>
      </PortalCard>

      {/* 5. Preferences (Theme & Language) */}
      <PortalCard className="p-6 space-y-4">
        <h2 className="text-base font-bold text-portal-text flex items-center gap-2">
          <Globe className="w-5 h-5 text-amber-500" />
          تفضيلات العرض واللغة (Display & Preferences)
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div className="p-4 rounded-xl border border-portal-border bg-portal-card flex items-center justify-between">
            <div>
              <div className="font-bold text-xs text-portal-text">المظهر (Dark / Light Mode)</div>
              <div className="text-[11px] text-portal-muted">
                الوضع الحالي: {theme === 'DARK' ? 'داكن أسود مطفّي' : 'فاتح عالي التباين'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => toggleTheme({ syncApi: true, portalHeader: 'INSTRUCTORS' })}
              className="px-3 py-1.5 rounded-lg border border-portal-border hover:border-amber-500 text-xs font-bold flex items-center gap-1.5 transition-colors text-portal-text"
            >
              {theme === 'DARK' ? (
                <>
                  <Sun className="w-4 h-4 text-amber-400" /> الوضع الفاتح
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-amber-400" /> الوضع الداكن
                </>
              )}
            </button>
          </div>

          <div className="p-4 rounded-xl border border-portal-border bg-portal-card flex items-center justify-between">
            <div>
              <div className="font-bold text-xs text-portal-text">لغة الواجهة (Interface Language)</div>
              <div className="text-[11px] text-portal-muted">
                اللغة الحالية: {locale === 'ar' ? 'العربية (RTL)' : 'English (LTR)'}
              </div>
            </div>
            <button
              onClick={() => setLocale(locale === 'ar' ? 'en' : 'ar')}
              className="px-3 py-1.5 rounded-lg border border-portal-border hover:border-amber-500 text-xs font-bold flex items-center gap-1.5 transition-colors text-portal-text"
            >
              <Globe className="w-4 h-4 text-amber-400" />
              {locale === 'ar' ? 'Switch to English' : 'التحويل للعربية'}
            </button>
          </div>
        </div>
      </PortalCard>

      {/* 2FA Setup Modal */}
      <PortalModal
        isOpen={mfaSetupModalOpen}
        onClose={() => {
          setMfaSetupModalOpen(false);
          setRecoveryCodes([]);
          setMfaCode('');
        }}
        title="إعداد وتفعيل المصادقة الثنائية (2FA TOTP Setup)"
      >
        <div className="space-y-4">
          {recoveryCodes.length > 0 ? (
            <div className="space-y-3">
              <div className="p-3 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span>تم تفعيل المصادقة الثنائية بنجاح! احفظ رموز الاسترداد في مكان آمن.</span>
              </div>
              <div className="p-3 rounded-lg bg-portal-card border border-portal-border space-y-2">
                <span className="text-xs font-semibold text-portal-text block">
                  رموز الاسترداد الاحتياطية (Recovery Codes):
                </span>
                <div className="grid grid-cols-2 gap-2 text-xs ltr-code font-mono text-amber-400">
                  {recoveryCodes.map((code, idx) => (
                    <div key={idx} className="p-1.5 rounded bg-portal-elevated text-center">
                      {code}
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex justify-end pt-2">
                <ActionButton
                  variant="gold"
                  onClick={() => {
                    setMfaSetupModalOpen(false);
                    setRecoveryCodes([]);
                  }}
                >
                  تم حفظ الرموز بنجاح
                </ActionButton>
              </div>
            </div>
          ) : (
            <form onSubmit={handleConfirm2fa} className="space-y-4">
              <p className="text-xs text-portal-muted leading-relaxed">
                امسح رمز الاستجابة السريعة (QR Code) باستخدام تطبيق المصادقة الخاص بك (Google Authenticator أو Microsoft Authenticator)، ثم أدخل الرمز المكون من 6 أرقام لتأكيد الربط.
              </p>

              {mfaSecretData?.otpauthUrl && (
                <div className="flex flex-col items-center justify-center p-4 bg-white rounded-xl mx-auto w-fit">
                  <QrCodeCanvas
                    value={mfaSecretData.otpauthUrl}
                    size={180}
                    alt="Two Factor Authentication QR Code"
                  />
                </div>
              )}

              {mfaSecretData?.secret && (
                <div className="p-2.5 rounded-lg bg-portal-card border border-portal-border flex items-center justify-between text-xs">
                  <span className="text-portal-muted font-medium">المفتاح اليدوي:</span>
                  <span className="font-mono text-amber-400 ltr-code font-bold">
                    {mfaSecretData.secret}
                  </span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-portal-muted mb-1">
                  رمز التحقق المكون من 6 أرقام من التطبيق
                </label>
                <PortalInput
                  required
                  maxLength={6}
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="123456"
                  className="ltr-code text-center tracking-widest text-base font-bold"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <ActionButton variant="secondary" onClick={() => setMfaSetupModalOpen(false)}>
                  إلغاء
                </ActionButton>
                <ActionButton variant="gold" type="submit" disabled={isPendingMfa}>
                  {isPendingMfa ? 'جاري التحقق...' : 'تأكيد وتفعيل الحماية'}
                </ActionButton>
              </div>
            </form>
          )}
        </div>
      </PortalModal>
    </div>
  );
}
