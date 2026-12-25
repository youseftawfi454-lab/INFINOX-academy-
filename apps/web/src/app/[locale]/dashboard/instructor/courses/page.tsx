'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, Plus, Settings2 } from 'lucide-react';
import { FilterBar, ResponsiveDataTable, type DataColumn } from '@/components/dashboard/DashboardKit';
import { ListSkeleton, ProblemAlert, TierBadge } from '@/components/ui/StateBlocks';
import { contentAdminApi } from '@/lib/api/dashboard-services';
import { coursesApi } from '@/lib/api/services';
import type { AccountTierCode, CourseLevel, CourseListItem } from '@/lib/api/types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export default function InstructorCoursesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();

  const [courses, setCourses] = useState<CourseListItem[]>([]);
  const [levels, setLevels] = useState<CourseLevel[]>([]);
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const [slug, setSlug] = useState('');
  const [titleAr, setTitleAr] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [summaryAr, setSummaryAr] = useState('');
  const [summaryEn, setSummaryEn] = useState('');
  const [descriptionAr, setDescriptionAr] = useState('');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [levelId, setLevelId] = useState('');
  const [requiredTier, setRequiredTier] = useState<AccountTierCode>('ACADEMY_FREE');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [listRes, levelsRes] = await Promise.all([
        coursesApi.list({ page: 1, limit: 30, search: search || undefined }),
        coursesApi.listLevels().catch(() => [] as CourseLevel[]),
      ]);
      setCourses(listRes.items ?? []);
      const lvl = Array.isArray(levelsRes) ? levelsRes : [];
      setLevels(lvl);
      if (lvl.length > 0 && !levelId) {
        setLevelId(lvl[0].id);
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [search, levelId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      await contentAdminApi.createCourse({
        slug: slug.trim().toLowerCase(),
        titleAr: titleAr.trim(),
        titleEn: titleEn.trim(),
        summaryAr: summaryAr.trim(),
        summaryEn: summaryEn.trim(),
        descriptionAr: descriptionAr.trim(),
        descriptionEn: descriptionEn.trim(),
        levelId,
        requiredTier,
        publishStatus: 'DRAFT',
      });
      setShowCreate(false);
      setSlug('');
      setTitleAr('');
      setTitleEn('');
      setSummaryAr('');
      setSummaryEn('');
      setDescriptionAr('');
      setDescriptionEn('');
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setCreating(false);
    }
  };

  const columns: DataColumn<CourseListItem>[] = [
    {
      key: 'level',
      header: messages.instructor.levelLabel,
      render: (row) => (
        <span dir="ltr" className="font-mono font-bold text-copper-amber">
          {row.level.code}
        </span>
      ),
    },
    {
      key: 'title',
      header: messages.instructor.courseTitleCol,
      render: (row) => (
        <div>
          <p className="font-bold text-white">{locale === 'ar' ? row.titleAr : row.titleEn}</p>
          <p dir="ltr" className="font-mono text-[10px] text-ink-muted">
            {row.slug}
          </p>
        </div>
      ),
    },
    {
      key: 'tier',
      header: messages.instructor.requiredTierLabel,
      render: (row) => <TierBadge tier={row.requiredTier} />,
    },
    {
      key: 'actions',
      header: messages.dashboard.actionsCol,
      render: (row) => (
        <Link
          href={`/${locale}/dashboard/instructor/courses/${encodeURIComponent(row.slug)}`}
          className="inline-flex h-8 items-center gap-1.5 rounded-cta border border-gold-cta/60 px-3 text-[11px] font-semibold text-gold-cta hover:bg-gold-cta hover:text-ink-onGold"
        >
          <Settings2 className="h-3.5 w-3.5" />
          <span>{messages.instructor.manageCourseCta}</span>
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">{messages.instructor.navCourses}</h2>
          <p className="text-xs text-ink-secondary">{messages.instructor.ownershipBadge}</p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex h-10 items-center gap-1.5 rounded-cta bg-gold-cta px-4 text-xs font-bold text-ink-onGold hover:bg-gold-hover"
        >
          <Plus className="h-4 w-4" />
          <span>{messages.instructor.createCourseCta}</span>
        </button>
      </div>

      {error ? <ProblemAlert error={error} onRetry={load} /> : null}

      {showCreate ? (
        <form
          onSubmit={handleCreate}
          className="rounded-card border border-copper-core/50 bg-[#121212] p-5 space-y-4"
        >
          <h3 className="text-sm font-bold text-white">{messages.instructor.createCourseCta}</h3>
          <div className="grid gap-4 md:grid-cols-2">
            <input
              type="text"
              required
              dir="ltr"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="fx-risk-management-basics"
              className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white focus:border-gold-cta focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={levelId}
                onChange={(e) => setLevelId(e.target.value)}
                className="h-10 rounded-cta border border-line-dark bg-black px-2 text-xs text-white"
              >
                {levels.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.code} — {locale === 'ar' ? l.titleAr : l.titleEn}
                  </option>
                ))}
              </select>
              <select
                value={requiredTier}
                onChange={(e) => setRequiredTier(e.target.value as AccountTierCode)}
                className="h-10 rounded-cta border border-line-dark bg-black px-2 text-xs text-white"
              >
                <option value="ACADEMY_FREE">ACADEMY_FREE</option>
                <option value="DEMO_TRADER">DEMO_TRADER</option>
                <option value="LIVE_CLIENT">LIVE_CLIENT</option>
                <option value="VIP_CLIENT">VIP_CLIENT</option>
              </select>
            </div>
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
            <input
              type="text"
              required
              value={summaryAr}
              onChange={(e) => setSummaryAr(e.target.value)}
              placeholder={messages.instructor.summaryArPlaceholder}
              className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
            />
            <input
              type="text"
              required
              dir="ltr"
              value={summaryEn}
              onChange={(e) => setSummaryEn(e.target.value)}
              placeholder={messages.instructor.summaryEnPlaceholder}
              className="h-10 rounded-cta border border-line-dark bg-black px-3 text-xs text-white"
            />
            <textarea
              required
              rows={3}
              value={descriptionAr}
              onChange={(e) => setDescriptionAr(e.target.value)}
              placeholder={messages.instructor.descArPlaceholder}
              className="rounded-lg border border-line-dark bg-black p-3 text-xs text-white"
            />
            <textarea
              required
              rows={3}
              dir="ltr"
              value={descriptionEn}
              onChange={(e) => setDescriptionEn(e.target.value)}
              placeholder={messages.instructor.descEnPlaceholder}
              className="rounded-lg border border-line-dark bg-black p-3 text-xs text-white"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="h-9 rounded-cta border border-line-dark px-4 text-xs text-white"
            >
              {messages.common.cancel}
            </button>
            <button
              type="submit"
              disabled={creating}
              className="inline-flex h-9 items-center gap-1.5 rounded-cta bg-gold-cta px-5 text-xs font-bold text-ink-onGold disabled:opacity-50"
            >
              {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              <span>{messages.dashboard.saveChanges}</span>
            </button>
          </div>
        </form>
      ) : null}

      <FilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder={messages.dashboard.searchPlaceholder}
      />

      {loading ? (
        <ListSkeleton rows={5} />
      ) : (
        <ResponsiveDataTable
          rows={courses}
          columns={columns}
          emptyTitle={messages.student.emptyCoursesTitle}
          emptyDescription={messages.student.emptyCoursesDesc}
        />
      )}
    </div>
  );
}
