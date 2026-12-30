'use client';

import React, { useState, useTransition } from 'react';
import { administrationApi } from '@/portals/administration/api';
import { ChangePasswordCard } from '@/components/account/ChangePasswordCard';
import { ActionButton, StatusBadge, PortalCard } from '@/components/ui/StateBlocks';
import { UserCog, ShieldCheck, Lock, Moon, Sun } from 'lucide-react';
import { useLocale } from '@/lib/i18n/locale-context';
import { useTheme } from '@/lib/theme/theme-context';
import { useAdminAuth } from '@/portals/administration/auth-context';

export default function AdminSecurityPage() {
  const { locale, setLocale } = useLocale();
  const { theme, setTheme } = useTheme();
  const { logoutAll } = useAdminAuth();

  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleLogoutAllAdmin = () => {
    startTransition(async () => {
      try {
        setError(null);
        await administrationApi.logoutAllAdminSessions();
        await logoutAll();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to revoke administration sessions.');
      }
    });
  };

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-portal-text flex items-center gap-2">
            <UserCog className="w-6 h-6 text-amber-500" />
            إعدادات أمان الحساب وإدارة الجلسات (Staff Security & 2FA)
          </h1>
          <p className="text-sm text-portal-muted mt-1">
            تغيير كلمة المرور، إدارة التحقق الثنائي (TOTP)، وإعدادات اللغة والمظهر لبوابة الإدارة المركزية.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Change Password Card */}
        <ChangePasswordCard onSubmit={(payload) => administrationApi.changeOwnPassword(payload)} />

        {/* Preferences & 2FA Card */}
        <PortalCard className="p-6 space-y-4">
          <h2 className="text-lg font-bold text-portal-text flex items-center gap-2">
            <Lock className="w-5 h-5 text-amber-500" />
            تفضيلات الواجهة والتحقق الثنائي (2FA)
          </h2>
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between p-3 rounded-lg bg-portal-card border border-portal-border">
              <div>
                <span className="font-bold text-portal-text">التحقق الثنائي (TOTP)</span>
                <p className="text-portal-muted">مفعل حصرياً ومطلوب لجميع مدراء النظام (Super Admin)</p>
              </div>
              <StatusBadge status="ACTIVE" />
            </div>

            <div className="flex items-center justify-between p-3 rounded-lg bg-portal-card border border-portal-border">
              <div>
                <span className="font-bold text-portal-text">لغة الواجهة المفضلة</span>
                <p className="text-portal-muted">التبديل بين العربية والإنجليزية</p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setLocale('ar')}
                  className={`px-3 py-1 rounded text-xs font-semibold ${locale === 'ar' ? 'bg-amber-500 text-black' : 'bg-portal-card text-portal-text border border-portal-border'}`}
                >
                  العربية
                </button>
                <button
                  onClick={() => setLocale('en')}
                  className={`px-3 py-1 rounded text-xs font-semibold ${locale === 'en' ? 'bg-amber-500 text-black' : 'bg-portal-card text-portal-text border border-portal-border'}`}
                >
                  English
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between p-3 rounded-lg bg-portal-card border border-portal-border">
              <div>
                <span className="font-bold text-portal-text">المظهر (Dark / Light Mode)</span>
                <p className="text-portal-muted">تبديل نمط الألوان</p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setTheme(theme === 'DARK' ? 'LIGHT' : 'DARK', {
                    syncApi: true,
                    portalHeader: 'ADMINISTRATION',
                  })
                }
                className="px-3 py-1.5 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/30 flex items-center gap-1.5 font-semibold"
              >
                {theme === 'DARK' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                {theme === 'DARK' ? 'الوضع الداكن' : 'الوضع المضيء'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-portal-card border border-portal-border">
              <div>
                <span className="font-bold text-portal-text">جلسات بوابة الإدارة (ADMINISTRATION)</span>
                <p className="text-portal-muted">إبطال جميع جلسات الدخول النشطة الخاصة ببوابة الإدارة فقط.</p>
              </div>
              <ActionButton variant="secondary" disabled={isPending} onClick={handleLogoutAllAdmin}>
                إبطال الكل
              </ActionButton>
            </div>
          </div>
        </PortalCard>
      </div>
    </div>
  );
}
