'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { DashboardRoleGuard } from '@/components/dashboard/DashboardGuards';
import {
  ConfirmActionModal,
  ResponsiveDataTable,
  StatusBadge,
  type DataColumn,
} from '@/components/dashboard/DashboardKit';
import { ListSkeleton, ProblemAlert } from '@/components/ui/StateBlocks';
import { contentAdminApi } from '@/lib/api/dashboard-services';
import type {
  VideoAssetRecord,
  VideoEncryptionCode,
  VideoProviderCode,
  VideoSecurityIncidentRecord,
  WatermarkProfileRecord,
  WatermarkScopeCode,
} from '@/lib/api/dashboard-types';
import { videoApi } from '@/lib/api/services';
import type { ActiveVideoSessionItem } from '@/lib/api/types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export default function AdminVideoSecurityPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();

  const [assets, setAssets] = useState<VideoAssetRecord[]>([]);
  const [watermarks, setWatermarks] = useState<WatermarkProfileRecord[]>([]);
  const [incidents, setIncidents] = useState<VideoSecurityIncidentRecord[]>([]);
  const [sessions, setSessions] = useState<ActiveVideoSessionItem[]>([]);
  const [revokeSessionId, setRevokeSessionId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  // VideoAsset form (encrypted provider ID only)
  const [provider, setProvider] = useState<VideoProviderCode>('MOCK_ENCRYPTED');
  const [providerVideoId, setProviderVideoId] = useState('');
  const [assetTitle, setAssetTitle] = useState('');
  const [encryptionMode, setEncryptionMode] = useState<VideoEncryptionCode>('HLS_AES_128');

  // WatermarkProfile form
  const [wmName, setWmName] = useState('');
  const [wmScope, setWmScope] = useState<WatermarkScopeCode>('GLOBAL_DEFAULT');
  const [wmTemplate, setWmTemplate] = useState('{{fullName}} | {{academyId8}} | {{maskedEmail}} | {{timestamp}}');
  const [wmOpacity, setWmOpacity] = useState(0.22);
  const [wmFontSize, setWmFontSize] = useState(14);
  const [wmInterval, setWmInterval] = useState(10);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [aRes, wRes, iRes, sRes] = await Promise.all([
        contentAdminApi.listVideoAssets().catch(() => [] as VideoAssetRecord[]),
        contentAdminApi.listWatermarkProfiles().catch(() => [] as WatermarkProfileRecord[]),
        contentAdminApi.listSecurityIncidents().catch(() => [] as VideoSecurityIncidentRecord[]),
        videoApi.listActiveSessions().catch(() => [] as ActiveVideoSessionItem[]),
      ]);
      setAssets(Array.isArray(aRes) ? aRes : []);
      setWatermarks(Array.isArray(wRes) ? wRes : []);
      setIncidents(Array.isArray(iRes) ? iRes : []);
      setSessions(Array.isArray(sRes) ? sRes : []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRegisterAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await contentAdminApi.registerVideoAsset({
        provider,
        providerVideoId: providerVideoId.trim(),
        title: assetTitle.trim(),
        encryptionMode,
        availableQualities: ['360p', '720p', '1080p'],
      });
      setProviderVideoId('');
      setAssetTitle('');
      setNotice(messages.instructor.videoAssetRegistered);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateWatermark = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await contentAdminApi.createWatermarkProfile({
        name: wmName.trim(),
        scope: wmScope,
        templateText: wmTemplate.trim(),
        opacity: Number(wmOpacity),
        fontSize: Number(wmFontSize),
        moveIntervalSeconds: Number(wmInterval),
        enabled: true,
        isDefault: wmScope === 'GLOBAL_DEFAULT',
      });
      setWmName('');
      setNotice(messages.dashboard.savedSuccess);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleRevokeSession = async () => {
    if (!revokeSessionId) return;
    setSaving(true);
    setError(null);
    try {
      await videoApi.revokeSession(revokeSessionId);
      setRevokeSessionId(null);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const assetColumns: DataColumn<VideoAssetRecord>[] = [
    {
      key: 'title',
      header: messages.instructor.videoAssetTitlePlaceholder,
      render: (row) => (
        <div>
          <p className="font-bold text-white">{row.title}</p>
          <p dir="ltr" className="font-mono text-[10px] text-ink-muted">
            {row.provider} • {row.providerVideoId}
          </p>
        </div>
      ),
    },
    {
      key: 'enc',
      header: messages.admin.encryptionCol,
      render: (row) => (
        <span dir="ltr" className="font-mono text-xs text-emerald-300">
          {row.encryptionMode}
        </span>
      ),
    },
    {
      key: 'status',
      header: messages.dashboard.statusCol,
      render: (row) => <StatusBadge status={row.status} />,
    },
  ];

  const incidentColumns: DataColumn<VideoSecurityIncidentRecord>[] = [
    {
      key: 'type',
      header: messages.admin.incidentTypeCol,
      render: (row) => (
        <span dir="ltr" className="font-mono text-xs font-bold text-white">
          {row.incidentType}
        </span>
      ),
    },
    {
      key: 'severity',
      header: messages.admin.severityCol,
      render: (row) => <StatusBadge status={row.severity} />,
    },
    {
      key: 'time',
      header: messages.admin.timestampCol,
      render: (row) => (
        <span dir="ltr" className="font-mono text-[11px] text-ink-muted">
          {new Date(row.createdAt).toLocaleString(locale === 'ar' ? 'ar-AE' : 'en-US')}
        </span>
      ),
    },
  ];

  return (
    <DashboardRoleGuard locale={locale} allowedRoles={['SUPER_ADMIN', 'ACADEMY_MANAGER']} enforceAdminMfa>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-white">{messages.admin.navVideoSecurity}</h2>
            <p className="text-xs text-ink-secondary">{messages.instructor.encryptedOnlyHint}</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded border border-emerald-500/40 bg-emerald-950/30 px-3 py-1 text-xs font-semibold text-emerald-300">
            <ShieldCheck className="h-4 w-4" />
            <span dir="ltr">HLS_AES_128 / MULTI_DRM_READY</span>
          </span>
        </div>

        {error ? <ProblemAlert error={error} onRetry={load} /> : null}
        {notice ? (
          <div className="rounded-card border border-emerald-500/40 bg-emerald-950/30 p-3 text-xs text-emerald-300">
            {notice}
          </div>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-2">
          <form onSubmit={handleRegisterAsset} className="rounded-card border border-line-dark bg-[#121212] p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">{messages.instructor.registerVideoAssetTitle}</h3>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value as VideoProviderCode)}
                className="h-10 rounded-cta border border-line-dark bg-black px-2 text-xs text-white"
              >
                <option value="MOCK_ENCRYPTED">MOCK_ENCRYPTED</option>
                <option value="MUX">MUX</option>
                <option value="CLOUDFLARE_STREAM">CLOUDFLARE_STREAM</option>
                <option value="BUNNY_STREAM">BUNNY_STREAM</option>
              </select>
              <select
                value={encryptionMode}
                onChange={(e) => setEncryptionMode(e.target.value as VideoEncryptionCode)}
                className="h-10 rounded-cta border border-line-dark bg-black px-2 text-xs text-white"
              >
                <option value="HLS_AES_128">HLS_AES_128</option>
                <option value="MULTI_DRM_READY">MULTI_DRM_READY</option>
              </select>
            </div>
            <input
              type="text"
              required
              dir="ltr"
              value={providerVideoId}
              onChange={(e) => setProviderVideoId(e.target.value)}
              placeholder="provider-video-asset-id"
              className="h-10 w-full rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
            />
            <input
              type="text"
              required
              value={assetTitle}
              onChange={(e) => setAssetTitle(e.target.value)}
              placeholder={messages.instructor.videoAssetTitlePlaceholder}
              className="h-10 w-full rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-9 items-center gap-1.5 rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              <span>{messages.instructor.registerAssetBtn}</span>
            </button>
          </form>

          <form onSubmit={handleCreateWatermark} className="rounded-card border border-line-dark bg-[#121212] p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">{messages.admin.watermarkProfileTitle}</h3>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={wmName}
                onChange={(e) => setWmName(e.target.value)}
                placeholder={messages.admin.watermarkNamePlaceholder}
                className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
              />
              <select
                value={wmScope}
                onChange={(e) => setWmScope(e.target.value as WatermarkScopeCode)}
                className="h-10 rounded-cta border border-line-dark bg-black px-2 text-xs text-white"
              >
                <option value="GLOBAL_DEFAULT">GLOBAL_DEFAULT</option>
                <option value="COURSE">COURSE</option>
                <option value="LESSON">LESSON</option>
              </select>
            </div>
            <input
              type="text"
              required
              dir="ltr"
              value={wmTemplate}
              onChange={(e) => setWmTemplate(e.target.value)}
              className="h-10 w-full rounded-cta border border-line-dark bg-black px-3 font-mono text-[11px] text-white"
            />
            <div className="grid grid-cols-3 gap-2 text-xs">
              <input
                type="number"
                step="0.05"
                min={0.05}
                max={0.8}
                value={wmOpacity}
                onChange={(e) => setWmOpacity(Number(e.target.value))}
                className="h-9 rounded border border-line-dark bg-black px-2 text-white"
              />
              <input
                type="number"
                min={10}
                max={28}
                value={wmFontSize}
                onChange={(e) => setWmFontSize(Number(e.target.value))}
                className="h-9 rounded border border-line-dark bg-black px-2 text-white"
              />
              <input
                type="number"
                min={3}
                max={60}
                value={wmInterval}
                onChange={(e) => setWmInterval(Number(e.target.value))}
                className="h-9 rounded border border-line-dark bg-black px-2 text-white"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-gold-cta/60 px-4 text-xs font-bold text-gold-cta hover:bg-gold-cta hover:text-ink-onGold"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{messages.dashboard.saveChanges}</span>
            </button>
          </form>
        </div>

        {loading ? (
          <ListSkeleton rows={4} />
        ) : (
          <>
            <section className="space-y-3">
              <h3 className="text-sm font-bold text-white">{messages.admin.registeredAssetsTitle}</h3>
              <ResponsiveDataTable
                rows={assets}
                columns={assetColumns}
                emptyTitle={messages.admin.emptyAssetsTitle}
                emptyDescription={messages.instructor.encryptedOnlyHint}
              />
            </section>

            <section className="space-y-3">
              <h3 className="text-sm font-bold text-white">{messages.admin.watermarkProfilesListTitle}</h3>
              <div className="grid gap-3 md:grid-cols-2">
                {watermarks.map((wm) => (
                  <div key={wm.id} className="rounded-card border border-line-dark bg-[#121212] p-4 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white">{wm.name}</span>
                      <StatusBadge status={wm.enabled ? 'ACTIVE' : 'DRAFT'} label={wm.scope} />
                    </div>
                    <p dir="ltr" className="font-mono text-[11px] text-copper-amber truncate">
                      {wm.templateText}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-3">
              <h3 className="text-sm font-bold text-white">{messages.admin.securityIncidentsTitle}</h3>
              <ResponsiveDataTable
                rows={incidents}
                columns={incidentColumns}
                emptyTitle={messages.admin.emptyIncidentsTitle}
                emptyDescription={messages.admin.emptyIncidentsDesc}
              />
            </section>

            <section className="rounded-card border border-line-dark bg-[#121212] p-5 space-y-3">
              <h3 className="text-sm font-bold text-white">{messages.video.activeSessionsTitle}</h3>
              {sessions.length === 0 ? (
                <p className="text-xs text-ink-muted">{messages.student.noActiveDevices}</p>
              ) : (
                <div className="divide-y divide-line-dark">
                  {sessions.map((s) => (
                    <div key={s.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                      <span dir="ltr" className="font-mono text-white">
                        {s.platform} • {s.id.slice(0, 8)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setRevokeSessionId(s.id)}
                        className="inline-flex h-8 items-center gap-1 rounded border border-copper-glow/50 px-2.5 text-[11px] text-copper-amber"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{messages.video.revokeSession}</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        <ConfirmActionModal
          open={Boolean(revokeSessionId)}
          title={messages.video.revokeSession}
          description={messages.student.revokeDeviceConfirmDesc}
          confirmLabel={messages.video.revokeSession}
          busy={saving}
          onCancel={() => setRevokeSessionId(null)}
          onConfirm={() => void handleRevokeSession()}
        />
      </div>
    </DashboardRoleGuard>
  );
}
