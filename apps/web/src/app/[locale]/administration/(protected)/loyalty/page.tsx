'q-disable-ssr'
'use client';

import React, { useEffect, useState, useTransition } from 'react';
import { administrationApi } from '@/portals/administration/api';
import type { AdminLoyaltySettingsRecord } from '@/portals/administration/types';
import { ActionButton, StatusBadge, PortalCard, PortalTable, PortalInput } from '@/components/ui/StateBlocks';
import { Sparkles, Award, CheckCircle, RefreshCw } from 'lucide-react';

export default function AdminLoyaltyPage() {
  const [settings, setSettings] = useState<AdminLoyaltySettingsRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const fetchLoyalty = () => {
    administrationApi.getLoyaltySettings()
      .then((res) => {
        setSettings(res);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load loyalty settings.');
      });
  };

  useEffect(() => {
    fetchLoyalty();
  }, []);

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    startTransition(async () => {
      try {
        setSuccessMsg(null);
        const updated = await administrationApi.updateLoyaltySettings(settings);
        setSettings(updated);
        setSuccessMsg('تم تحديث إعدادات نظام نقاط الولاء والمسابقات بنجاح.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to update loyalty settings.');
      }
    });
  };

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-portal-text flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-amber-500" />
            نظام نقاط الولاء والمسابقات التعليمية (Loyalty & Gamification)
          </h1>
          <p className="text-sm text-portal-muted mt-1">
            ضبط حوافز النقاط لإكمال الدروس، اجتياز الاختبارات، حضور البث المباشر، والمكافآت اليومية.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
          {error}
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-sm flex items-center gap-2">
          <CheckCircle className="w-4 h-4" /> {successMsg}
        </div>
      )}

      {settings && (
        <PortalCard className="p-6">
          <form onSubmit={handleSaveSettings} className="space-y-6 max-w-2xl">
            <div className="flex items-center justify-between p-4 rounded-lg bg-portal-card border border-portal-border">
              <div>
                <span className="font-bold text-portal-text">تفعيل نظام الولاء والتحفيز</span>
                <p className="text-xs text-portal-muted mt-0.5">منح النقاط تلقائياً عند إنجاز الأنشطة الأكاديمية</p>
              </div>
              <input
                type="checkbox"
                checked={settings.enabled}
                onChange={(e) => setSettings({ ...settings, enabled: e.target.checked })}
                className="w-5 h-5 accent-amber-500 rounded cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-portal-muted mb-1">نقاط إكمال الدرس</label>
                <PortalInput
                  type="number"
                  value={settings.lessonCompletePoints}
                  onChange={(e) => setSettings({ ...settings, lessonCompletePoints: Number(e.target.value) })}
                  className="ltr-code font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-portal-muted mb-1">نقاط اجتياز الاختبار</label>
                <PortalInput
                  type="number"
                  value={settings.quizPassPoints}
                  onChange={(e) => setSettings({ ...settings, quizPassPoints: Number(e.target.value) })}
                  className="ltr-code font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-portal-muted mb-1">نقاط حضور المحاضرة المباشرة</label>
                <PortalInput
                  type="number"
                  value={settings.liveAttendancePoints}
                  onChange={(e) => setSettings({ ...settings, liveAttendancePoints: Number(e.target.value) })}
                  className="ltr-code font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-portal-muted mb-1">مكافأة الحضور اليومي المتتالي</label>
                <PortalInput
                  type="number"
                  value={settings.dailyStreakBonusPoints}
                  onChange={(e) => setSettings({ ...settings, dailyStreakBonusPoints: Number(e.target.value) })}
                  className="ltr-code font-bold"
                />
              </div>
            </div>

            <div className="flex justify-end pt-4">
              <ActionButton variant="gold" type="submit" disabled={isPending}>
                {isPending ? 'جاري الحفظ...' : 'حفظ إعدادات نظام الولاء'}
              </ActionButton>
            </div>
          </form>
        </PortalCard>
      )}
    </div>
  );
}
