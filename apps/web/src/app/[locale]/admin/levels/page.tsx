'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { DashboardRoleGuard } from '@/components/dashboard/DashboardGuards';
import { CardGridSkeleton, ProblemAlert } from '@/components/ui/StateBlocks';
import { coursesApi } from '@/lib/api/services';
import type { CourseLevel } from '@/lib/api/types';
import { useLocale, type SupportedLocale } from '@/lib/i18n/locale-context';

export default function AdminLevelsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = use(params);
  const locale: SupportedLocale = raw === 'en' ? 'en' : 'ar';
  const { messages } = useLocale();

  const [levels, setLevels] = useState<CourseLevel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await coursesApi.listLevels();
      setLevels(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <DashboardRoleGuard
      locale={locale}
      allowedRoles={['SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR']}
      enforceAdminMfa
    >
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-white">{messages.admin.navLevels}</h2>
          <p className="text-xs text-ink-secondary">{messages.admin.levelsSubtitle}</p>
        </div>

        {error ? <ProblemAlert error={error} onRetry={load} /> : null}

        {loading ? (
          <CardGridSkeleton count={4} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {levels.map((lvl) => (
              <section
                key={lvl.id}
                className="rounded-card border border-line-dark bg-[#121212] p-6 space-y-2.5"
              >
                <span dir="ltr" className="font-mono text-3xl font-bold text-gold-cta">
                  {lvl.code}
                </span>
                <h3 className="text-base font-bold text-white">
                  {locale === 'ar' ? lvl.titleAr : lvl.titleEn}
                </h3>
                <p className="text-xs leading-relaxed text-ink-secondary">
                  {locale === 'ar' ? lvl.descriptionAr : lvl.descriptionEn}
                </p>
              </section>
            ))}
          </div>
        )}
      </div>
    </DashboardRoleGuard>
  );
}
