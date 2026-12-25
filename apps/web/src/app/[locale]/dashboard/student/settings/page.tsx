'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Laptop, Loader2, Shield, Trash2 } from 'lucide-react';
import { ConfirmActionModal, StatusBadge } from '@/components/dashboard/DashboardKit';
import { ProblemAlert } from '@/components/ui/StateBlocks';
import { studentDashboardApi } from '@/lib/api/dashboard-services';
import { videoApi } from '@/lib/api/services';
import type { ActiveVideoSessionItem } from '@/lib/api/types';
import { useAuth } from '@/lib/auth/auth-context';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export default function StudentSettingsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();
  const { user, refreshUser } = useAuth();

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [sessions, setSessions] = useState<ActiveVideoSessionItem[]>([]);
  const [revokeTargetId, setRevokeTargetId] = useState<string | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  const loadSessions = useCallback(async () => {
    try {
      const list = await videoApi.listActiveSessions();
      setSessions(Array.isArray(list) ? list : []);
    } catch {
      setSessions([]);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setNotice(null);
    setError(null);
    try {
      await studentDashboardApi.updateProfile({ fullName: fullName.trim() });
      await refreshUser();
      setNotice(messages.dashboard.savedSuccess);
    } catch (err) {
      setError(err);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    setNotice(null);
    setError(null);
    try {
      await studentDashboardApi.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setNotice(messages.dashboard.savedSuccess);
    } catch (err) {
      setError(err);
    } finally {
      setSavingPassword(false);
    }
  };

  const handleRevokeSession = async () => {
    if (!revokeTargetId) return;
    setRevoking(true);
    setError(null);
    try {
      await videoApi.revokeSession(revokeTargetId);
      setSessions((prev) => prev.filter((s) => s.id !== revokeTargetId));
      setRevokeTargetId(null);
    } catch (err) {
      setError(err);
    } finally {
      setRevoking(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-white">{messages.student.navSettings}</h2>
        <p className="text-xs text-ink-secondary">{messages.student.settingsSubtitle}</p>
      </div>

      {error ? <ProblemAlert error={error} /> : null}
      {notice ? (
        <div className="rounded-card border border-emerald-500/40 bg-emerald-950/30 p-3 text-xs text-emerald-300">
          {notice}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Profile */}
        <form
          onSubmit={handleSaveProfile}
          className="rounded-card border border-line-dark bg-[#121212] p-5 space-y-4"
        >
          <h3 className="text-sm font-bold text-white">{messages.student.profileSectionTitle}</h3>
          <div className="space-y-1.5">
            <label className="block text-xs text-ink-secondary">{messages.auth.fullNameLabel}</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="h-10 w-full rounded-cta border border-line-dark bg-black px-3 text-xs text-white focus:border-gold-cta focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs text-ink-secondary">{messages.auth.emailLabel}</label>
            <input
              type="email"
              disabled
              dir="ltr"
              value={user?.email ?? ''}
              className="h-10 w-full rounded-cta border border-line-dark bg-[#090909] px-3 text-xs text-ink-muted"
            />
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="inline-flex h-10 items-center gap-2 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold disabled:opacity-50"
          >
            {savingProfile ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            <span>{messages.dashboard.saveChanges}</span>
          </button>
        </form>

        {/* Password */}
        <form
          onSubmit={handleChangePassword}
          className="rounded-card border border-line-dark bg-[#121212] p-5 space-y-4"
        >
          <h3 className="text-sm font-bold text-white">{messages.student.passwordSectionTitle}</h3>
          <div className="space-y-1.5">
            <label className="block text-xs text-ink-secondary">{messages.student.currentPasswordLabel}</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="h-10 w-full rounded-cta border border-line-dark bg-black px-3 text-xs text-white focus:border-gold-cta focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs text-ink-secondary">{messages.auth.newPasswordLabel}</label>
            <input
              type="password"
              required
              minLength={10}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="h-10 w-full rounded-cta border border-line-dark bg-black px-3 text-xs text-white focus:border-gold-cta focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={savingPassword}
            className="inline-flex h-10 items-center gap-2 rounded-cta border border-gold-cta/60 px-5 text-xs font-bold text-gold-cta hover:bg-gold-cta hover:text-ink-onGold disabled:opacity-50"
          >
            {savingPassword ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            <span>{messages.student.updatePasswordCta}</span>
          </button>
        </form>
      </div>

      {/* 2FA Status */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-line-dark bg-[#121212] p-5">
        <div className="flex items-center gap-3">
          <Shield className="h-6 w-6 text-gold-cta" />
          <div>
            <h3 className="text-sm font-bold text-white">{messages.auth.mfaTitle}</h3>
            <div className="mt-1">
              <StatusBadge
                status={user?.mfaEnabled ? 'ACTIVE' : 'PENDING'}
                label={user?.mfaEnabled ? messages.student.mfaActive : messages.student.mfaInactive}
              />
            </div>
          </div>
        </div>
        <Link
          href={`/${locale}/mfa`}
          className="inline-flex h-9 items-center rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold hover:bg-gold-hover"
        >
          {messages.auth.mfaSetupNow}
        </Link>
      </section>

      {/* Active Video Devices / Sessions */}
      <section className="rounded-card border border-line-dark bg-[#121212] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">{messages.video.activeSessionsTitle}</h3>
          <Laptop className="h-4 w-4 text-copper-amber" />
        </div>
        {sessions.length === 0 ? (
          <p className="py-4 text-center text-xs text-ink-muted">{messages.student.noActiveDevices}</p>
        ) : (
          <div className="divide-y divide-line-dark">
            {sessions.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                <div className="space-y-0.5">
                  <p className="font-semibold text-white">{s.videoAsset?.title ?? s.platform}</p>
                  <p dir="ltr" className="font-mono text-[11px] text-ink-muted">
                    {s.platform} • {new Date(s.lastHeartbeatAt).toLocaleString(locale === 'ar' ? 'ar-AE' : 'en-US')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRevokeTargetId(s.id)}
                  className="inline-flex h-8 items-center gap-1 rounded border border-copper-glow/50 px-2.5 text-[11px] font-semibold text-copper-amber hover:bg-copper-deep/30"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{messages.video.revokeSession}</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <ConfirmActionModal
        open={Boolean(revokeTargetId)}
        title={messages.video.revokeSession}
        description={messages.student.revokeDeviceConfirmDesc}
        confirmLabel={messages.video.revokeSession}
        busy={revoking}
        onCancel={() => setRevokeTargetId(null)}
        onConfirm={() => void handleRevokeSession()}
      />
    </div>
  );
}
