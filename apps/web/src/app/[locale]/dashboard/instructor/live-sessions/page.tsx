'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, ShieldCheck } from 'lucide-react';
import { ResponsiveDataTable, StatusBadge, type DataColumn } from '@/components/dashboard/DashboardKit';
import { ListSkeleton, ProblemAlert, TierBadge } from '@/components/ui/StateBlocks';
import { contentAdminApi } from '@/lib/api/dashboard-services';
import type { VideoAssetRecord } from '@/lib/api/dashboard-types';
import { liveSessionsApi } from '@/lib/api/services';
import type { AccountTierCode, LiveSessionItem } from '@/lib/api/types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export default function InstructorLiveSessionsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();

  const [sessions, setSessions] = useState<LiveSessionItem[]>([]);
  const [assets, setAssets] = useState<VideoAssetRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  const [titleAr, setTitleAr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [descriptionAr, setDescriptionAr] = useState('');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [startAt, setStartAt] = useState('');
  const [endAt, setEndAt] = useState('');
  const [capacity, setCapacity] = useState(50);
  const [requiredTier, setRequiredTier] = useState<AccountTierCode>('DEMO_TRADER');
  const [recordingPick, setRecordingPick] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sRes, aRes] = await Promise.all([
        liveSessionsApi.list(),
        contentAdminApi.listVideoAssets().catch(() => [] as VideoAssetRecord[]),
      ]);
      setSessions(Array.isArray(sRes) ? sRes : []);
      setAssets(Array.isArray(aRes) ? aRes : []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await contentAdminApi.createLiveSession({
        titleAr: titleAr.trim(),
        titleEn: titleEn.trim(),
        descriptionAr: descriptionAr.trim(),
        descriptionEn: descriptionEn.trim(),
        startAt: new Date(startAt).toISOString(),
        endAt: new Date(endAt).toISOString(),
        timezone: 'UTC',
        capacity: Number(capacity),
        requiredTier,
      });
      setTitleAr('');
      setTitleEn('');
      setDescriptionAr('');
      setDescriptionEn('');
      setStartAt('');
      setEndAt('');
      setNotice(messages.dashboard.savedSuccess);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleLinkRecording = async (sessionId: string) => {
    const assetId = recordingPick[sessionId];
    if (!assetId) return;
    setSaving(true);
    setError(null);
    try {
      await contentAdminApi.linkSessionRecording(sessionId, assetId);
      setNotice(messages.instructor.recordingLinkedNotice);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const columns: DataColumn<LiveSessionItem>[] = [
    {
      key: 'title',
      header: messages.instructor.sessionTitleCol,
      render: (row) => (
        <div>
          <p className="font-bold text-white">{locale === 'ar' ? row.titleAr : row.titleEn}</p>
          <p dir="ltr" className="font-mono text-[10px] text-ink-muted">
            {new Date(row.startAt).toLocaleString(locale === 'ar' ? 'ar-AE' : 'en-US')}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: messages.dashboard.statusCol,
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'tier',
      header: messages.instructor.requiredTierLabel,
      render: (row) => <TierBadge tier={row.requiredTier} />,
    },
    {
      key: 'seats',
      header: messages.instructor.seatsCol,
      render: (row) => (
        <span dir="ltr" className="font-mono">
          {row.bookedCount}/{row.capacity}
        </span>
      ),
    },
    {
      key: 'recording',
      header: messages.instructor.linkRecordingCol,
      render: (row) => (
        <div className="flex items-center gap-2">
          <select
            value={recordingPick[row.id] ?? row.recordingVideoAssetId ?? ''}
            onChange={(e) => setRecordingPick((prev) => ({ ...prev, [row.id]: e.target.value }))}
            className="h-8 max-w-[160px] rounded border border-line-dark bg-black px-2 text-[11px] text-white"
          >
            <option value="">{messages.instructor.selectVideoAsset}</option>
            {assets.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={saving || !recordingPick[row.id]}
            onClick={() => void handleLinkRecording(row.id)}
            className="h-8 rounded border border-gold-cta/60 px-2.5 text-[11px] font-semibold text-gold-cta disabled:opacity-40"
          >
            {messages.dashboard.saveChanges}
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-white">{messages.instructor.navLive}</h2>
        <p className="text-xs text-ink-secondary">{messages.instructor.liveSubtitle}</p>
      </div>

      {error ? <ProblemAlert error={error} onRetry={load} /> : null}
      {notice ? (
        <div className="rounded-card border border-emerald-500/40 bg-emerald-950/30 p-3 text-xs text-emerald-300">
          {notice}
        </div>
      ) : null}

      <form onSubmit={handleSchedule} className="rounded-card border border-line-dark bg-[#121212] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-white">{messages.instructor.scheduleSessionTitle}</h3>
          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>HLS / VideoAsset</span>
          </span>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <input
            type="text"
            required
            value={titleAr}
            onChange={(e) => setTitleAr(e.target.value)}
            placeholder={messages.instructor.titleArPlaceholder}
            className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
          />
          <input
            type="text"
            required
            dir="ltr"
            value={titleEn}
            onChange={(e) => setTitleEn(e.target.value)}
            placeholder={messages.instructor.titleEnPlaceholder}
            className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
          />
          <textarea
            required
            rows={2}
            value={descriptionAr}
            onChange={(e) => setDescriptionAr(e.target.value)}
            placeholder={messages.instructor.descArPlaceholder}
            className="rounded-lg border border-line-dark bg-black p-3 text-xs text-white"
          />
          <textarea
            required
            rows={2}
            dir="ltr"
            value={descriptionEn}
            onChange={(e) => setDescriptionEn(e.target.value)}
            placeholder={messages.instructor.descEnPlaceholder}
            className="rounded-lg border border-line-dark bg-black p-3 text-xs text-white"
          />
          <input
            type="datetime-local"
            required
            value={startAt}
            onChange={(e) => setStartAt(e.target.value)}
            className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
          />
          <input
            type="datetime-local"
            required
            value={endAt}
            onChange={(e) => setEndAt(e.target.value)}
            className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
          />
          <input
            type="number"
            min={1}
            max={1000}
            value={capacity}
            onChange={(e) => setCapacity(Number(e.target.value))}
            className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
          />
          <select
            value={requiredTier}
            onChange={(e) => setRequiredTier(e.target.value as AccountTierCode)}
            className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
          >
            <option value="ACADEMY_FREE">ACADEMY_FREE</option>
            <option value="DEMO_TRADER">DEMO_TRADER</option>
            <option value="LIVE_CLIENT">LIVE_CLIENT</option>
            <option value="VIP_CLIENT">VIP_CLIENT</option>
          </select>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex h-10 items-center gap-1.5 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          <span>{messages.instructor.scheduleSessionTitle}</span>
        </button>
      </form>

      {loading ? (
        <ListSkeleton rows={4} />
      ) : (
        <ResponsiveDataTable
          rows={sessions}
          columns={columns}
          emptyTitle={messages.live.emptyTitle}
          emptyDescription={messages.live.emptyDesc}
        />
      )}
    </div>
  );
}
