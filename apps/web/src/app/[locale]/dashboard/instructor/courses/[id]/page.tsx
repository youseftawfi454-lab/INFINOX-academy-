'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Loader2, Lock, Plus, ShieldCheck } from 'lucide-react';
import { StatusBadge } from '@/components/dashboard/DashboardKit';
import { ListSkeleton, ProblemAlert } from '@/components/ui/StateBlocks';
import { contentAdminApi } from '@/lib/api/dashboard-services';
import type { VideoAssetRecord, VideoEncryptionCode, VideoProviderCode } from '@/lib/api/dashboard-types';
import { coursesApi } from '@/lib/api/services';
import type { CourseDetail, LessonType } from '@/lib/api/types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export default function InstructorCourseBuilderPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale: raw, id: slugOrId } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages, dir } = useLocale();
  const BackArrow = dir === 'rtl' ? ArrowRight : ArrowLeft;

  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [assets, setAssets] = useState<VideoAssetRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  // New module form
  const [modTitleAr, setModTitleAr] = useState('');
  const [modTitleEn, setModTitleEn] = useState('');

  // New lesson form (VideoAsset ONLY — zero raw video file URLs)
  const [targetModuleId, setTargetModuleId] = useState('');
  const [lessonTitleAr, setLessonTitleAr] = useState('');
  const [lessonTitleEn, setLessonTitleEn] = useState('');
  const [lessonType, setLessonType] = useState<LessonType>('ENCRYPTED_VIDEO');
  const [selectedAssetId, setSelectedAssetId] = useState('');
  const [contentAr, setContentAr] = useState('');
  const [contentEn, setContentEn] = useState('');

  // Inline VideoAsset registration (provider ID + encryption mode only)
  const [assetProvider, setAssetProvider] = useState<VideoProviderCode>('MOCK_ENCRYPTED');
  const [assetProviderVideoId, setAssetProviderVideoId] = useState('');
  const [assetTitle, setAssetTitle] = useState('');
  const [assetEncryption, setAssetEncryption] = useState<VideoEncryptionCode>('HLS_AES_128');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [detail, assetList] = await Promise.all([
        coursesApi.detail(slugOrId),
        contentAdminApi.listVideoAssets().catch(() => [] as VideoAssetRecord[]),
      ]);
      setCourse(detail);
      const validAssets = Array.isArray(assetList) ? assetList : [];
      setAssets(validAssets);
      if (detail.modules.length > 0 && !targetModuleId) {
        setTargetModuleId(detail.modules[0].id);
      }
      if (validAssets.length > 0 && !selectedAssetId) {
        setSelectedAssetId(validAssets[0].id);
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [slugOrId, targetModuleId, selectedAssetId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAddModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!course) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await contentAdminApi.addModule(course.id, {
        sortOrder: course.modules.length + 1,
        titleAr: modTitleAr.trim(),
        titleEn: modTitleEn.trim(),
      });
      setModTitleAr('');
      setModTitleEn('');
      setNotice(messages.dashboard.savedSuccess);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleRegisterAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const created = await contentAdminApi.registerVideoAsset({
        provider: assetProvider,
        providerVideoId: assetProviderVideoId.trim(),
        title: assetTitle.trim(),
        encryptionMode: assetEncryption,
        availableQualities: ['360p', '720p', '1080p'],
      });
      setAssetProviderVideoId('');
      setAssetTitle('');
      setSelectedAssetId(created.id);
      setNotice(messages.instructor.videoAssetRegistered);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleAddLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!course || !targetModuleId) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const targetMod = course.modules.find((m) => m.id === targetModuleId);
      await contentAdminApi.addLesson(targetModuleId, {
        sortOrder: (targetMod?.lessons.length ?? 0) + 1,
        titleAr: lessonTitleAr.trim(),
        titleEn: lessonTitleEn.trim(),
        lessonType,
        videoAssetId: lessonType === 'ENCRYPTED_VIDEO' || lessonType === 'LIVE_REPLAY' ? selectedAssetId || undefined : undefined,
        contentAr: lessonType === 'ARTICLE' ? contentAr.trim() : undefined,
        contentEn: lessonType === 'ARTICLE' ? contentEn.trim() : undefined,
        publishStatus: 'DRAFT',
      });
      setLessonTitleAr('');
      setLessonTitleEn('');
      setContentAr('');
      setContentEn('');
      setNotice(messages.dashboard.savedSuccess);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Link
          href={`/${locale}/dashboard/instructor/courses`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary hover:text-gold-cta"
        >
          <BackArrow className="h-4 w-4" />
          <span>{messages.instructor.navCourses}</span>
        </Link>
      </div>

      {error ? <ProblemAlert error={error} onRetry={load} /> : null}
      {notice ? (
        <div className="rounded-card border border-emerald-500/40 bg-emerald-950/30 p-3 text-xs text-emerald-300">
          {notice}
        </div>
      ) : null}

      {loading || !course ? (
        <ListSkeleton rows={4} />
      ) : (
        <>
          <section className="rounded-card border border-line-dark bg-[#121212] p-5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span dir="ltr" className="font-mono text-xs text-copper-amber">
                {course.level.code} • {course.slug}
              </span>
              <StatusBadge status={course.isExclusive ? 'REVIEW' : 'ACTIVE'} label={course.requiredTier} />
            </div>
            <h2 className="text-lg font-bold text-white">
              {locale === 'ar' ? course.titleAr : course.titleEn}
            </h2>
          </section>

          {/* Existing Curriculum */}
          <section className="space-y-3">
            {course.modules.map((mod) => (
              <div key={mod.id} className="rounded-card border border-line-dark bg-[#121212] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">
                    <span dir="ltr" className="me-2 font-mono text-copper-amber">
                      0{mod.sortOrder}
                    </span>
                    {locale === 'ar' ? mod.titleAr : mod.titleEn}
                  </h3>
                  <span dir="ltr" className="font-mono text-[11px] text-ink-muted">
                    {mod.lessons.length}
                  </span>
                </div>
                <div className="divide-y divide-line-dark">
                  {mod.lessons.map((l) => (
                    <div key={l.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                      <span className="text-white/90">{locale === 'ar' ? l.titleAr : l.titleEn}</span>
                      <div className="flex items-center gap-2">
                        {l.hasProtectedVideo ? (
                          <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400">
                            <Lock className="h-3 w-3" />
                            <span>HLS</span>
                          </span>
                        ) : null}
                        <span dir="ltr" className="font-mono text-[10px] text-ink-muted">
                          {l.lessonType}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Add Module */}
            <form onSubmit={handleAddModule} className="rounded-card border border-line-dark bg-[#121212] p-5 space-y-3">
              <h3 className="text-sm font-bold text-white">{messages.instructor.addModuleTitle}</h3>
              <input
                type="text"
                required
                value={modTitleAr}
                onChange={(e) => setModTitleAr(e.target.value)}
                placeholder={messages.instructor.titleArPlaceholder}
                className="h-10 w-full rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
              />
              <input
                type="text"
                required
                dir="ltr"
                value={modTitleEn}
                onChange={(e) => setModTitleEn(e.target.value)}
                placeholder={messages.instructor.titleEnPlaceholder}
                className="h-10 w-full rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
              />
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-9 items-center gap-1.5 rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{messages.instructor.addModuleTitle}</span>
              </button>
            </form>

            {/* Register Encrypted VideoAsset (NO raw download URL fields) */}
            <form onSubmit={handleRegisterAsset} className="rounded-card border border-copper-core/50 bg-[#121212] p-5 space-y-3">
              <div className="flex items-center gap-2 text-gold-cta">
                <ShieldCheck className="h-4 w-4" />
                <h3 className="text-sm font-bold text-white">{messages.instructor.registerVideoAssetTitle}</h3>
              </div>
              <p className="text-[11px] text-ink-secondary">{messages.instructor.encryptedOnlyHint}</p>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={assetProvider}
                  onChange={(e) => setAssetProvider(e.target.value as VideoProviderCode)}
                  className="h-10 rounded-cta border border-line-dark bg-black px-2 text-xs text-white"
                >
                  <option value="MOCK_ENCRYPTED">MOCK_ENCRYPTED</option>
                  <option value="MUX">MUX</option>
                  <option value="CLOUDFLARE_STREAM">CLOUDFLARE_STREAM</option>
                  <option value="BUNNY_STREAM">BUNNY_STREAM</option>
                </select>
                <select
                  value={assetEncryption}
                  onChange={(e) => setAssetEncryption(e.target.value as VideoEncryptionCode)}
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
                value={assetProviderVideoId}
                onChange={(e) => setAssetProviderVideoId(e.target.value)}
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
                className="inline-flex h-9 items-center gap-1.5 rounded-cta border border-gold-cta/60 px-4 text-xs font-bold text-gold-cta hover:bg-gold-cta hover:text-ink-onGold disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                <span>{messages.instructor.registerAssetBtn}</span>
              </button>
            </form>
          </div>

          {/* Add Lesson */}
          {course.modules.length > 0 ? (
            <form onSubmit={handleAddLesson} className="rounded-card border border-line-dark bg-[#121212] p-5 space-y-4">
              <h3 className="text-sm font-bold text-white">{messages.instructor.addLessonTitle}</h3>
              <div className="grid gap-3 md:grid-cols-3">
                <select
                  value={targetModuleId}
                  onChange={(e) => setTargetModuleId(e.target.value)}
                  className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
                >
                  {course.modules.map((m) => (
                    <option key={m.id} value={m.id}>
                      0{m.sortOrder} — {locale === 'ar' ? m.titleAr : m.titleEn}
                    </option>
                  ))}
                </select>
                <select
                  value={lessonType}
                  onChange={(e) => setLessonType(e.target.value as LessonType)}
                  className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
                >
                  <option value="ENCRYPTED_VIDEO">ENCRYPTED_VIDEO</option>
                  <option value="ARTICLE">ARTICLE</option>
                  <option value="PDF_GUIDE">PDF_GUIDE</option>
                  <option value="QUIZ">QUIZ</option>
                  <option value="LIVE_REPLAY">LIVE_REPLAY</option>
                </select>
                {lessonType === 'ENCRYPTED_VIDEO' || lessonType === 'LIVE_REPLAY' ? (
                  <select
                    value={selectedAssetId}
                    onChange={(e) => setSelectedAssetId(e.target.value)}
                    className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
                  >
                    <option value="">{messages.instructor.selectVideoAsset}</option>
                    {assets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.title} ({a.encryptionMode})
                      </option>
                    ))}
                  </select>
                ) : null}
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <input
                  type="text"
                  required
                  value={lessonTitleAr}
                  onChange={(e) => setLessonTitleAr(e.target.value)}
                  placeholder={messages.instructor.titleArPlaceholder}
                  className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
                />
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={lessonTitleEn}
                  onChange={(e) => setLessonTitleEn(e.target.value)}
                  placeholder={messages.instructor.titleEnPlaceholder}
                  className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
                />
              </div>
              {lessonType === 'ARTICLE' ? (
                <div className="grid gap-3 md:grid-cols-2">
                  <textarea
                    rows={4}
                    value={contentAr}
                    onChange={(e) => setContentAr(e.target.value)}
                    placeholder={messages.instructor.descArPlaceholder}
                    className="rounded-lg border border-line-dark bg-black p-3 text-xs text-white"
                  />
                  <textarea
                    rows={4}
                    dir="ltr"
                    value={contentEn}
                    onChange={(e) => setContentEn(e.target.value)}
                    placeholder={messages.instructor.descEnPlaceholder}
                    className="rounded-lg border border-line-dark bg-black p-3 text-xs text-white"
                  />
                </div>
              ) : null}
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-10 items-center gap-1.5 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                <span>{messages.instructor.addLessonTitle}</span>
              </button>
            </form>
          ) : null}
        </>
      )}
    </div>
  );
}
