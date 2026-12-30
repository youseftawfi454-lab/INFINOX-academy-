'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { administrationApi } from '@/portals/administration/api';
import {
  ActionButton,
  EmptyState,
  ListSkeleton,
  PortalCard,
  PortalTable,
  ProblemAlert,
  StatusBadge,
} from '@/components/ui/StateBlocks';
import { Layers, RefreshCw } from 'lucide-react';

interface AdminLevelRow {
  id: string;
  code: string;
  sortOrder: number;
  titleAr: string;
  titleEn: string;
  requiredTierCode?: string;
  activeCoursesCount: number;
  status: 'ACTIVE' | 'INACTIVE';
}

export default function AdminLevelsPage() {
  const [levels, setLevels] = useState<AdminLevelRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const fetchLevels = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const [levelsRes, coursesRes] = await Promise.all([
        administrationApi.listCourseLevels(),
        administrationApi.listCourses().catch(() => null),
      ]);

      const courseCountByLevelId = new Map<string, number>();
      const rawCourses = Array.isArray(coursesRes)
        ? coursesRes
        : coursesRes && Array.isArray(coursesRes.items)
          ? coursesRes.items
          : [];

      for (const course of rawCourses) {
        const levelId = typeof course.levelId === 'string' ? course.levelId : undefined;
        if (levelId) {
          courseCountByLevelId.set(levelId, (courseCountByLevelId.get(levelId) ?? 0) + 1);
        }
      }

      setLevels(
        (levelsRes ?? []).map((lvl) => ({
          id: lvl.id,
          code: lvl.code,
          sortOrder: lvl.sortOrder,
          titleAr: lvl.titleAr,
          titleEn: lvl.titleEn,
          requiredTierCode: lvl.requiredTierCode,
          activeCoursesCount: courseCountByLevelId.get(lvl.id) ?? 0,
          status: lvl.isActive === false ? 'INACTIVE' : 'ACTIVE',
        })),
      );
    } catch (err) {
      setError(err);
      setLevels([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchLevels();
  }, [fetchLevels]);

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-portal-ink flex items-center gap-2">
            <Layers className="w-6 h-6 text-amber-500" />
            إدارة المستويات التعليمية الأربعة (01–04)
          </h1>
          <p className="text-sm text-portal-secondary mt-1">
            تنظيم تدرج الطالب الأكاديمي، ترتيب المسارات، ومراقبة تفعيل المستويات عبر البوابات الثلاث.
          </p>
        </div>

        <ActionButton variant="secondary" onClick={() => void fetchLevels()} disabled={loading}>
          <RefreshCw className={`w-3.5 h-3.5 me-1.5 ${loading ? 'animate-spin' : ''}`} />
          تحديث
        </ActionButton>
      </div>

      {error ? <ProblemAlert error={error} onRetry={() => void fetchLevels()} /> : null}

      <PortalCard className="p-6 space-y-4">
        {loading ? (
          <ListSkeleton rows={4} />
        ) : levels.length === 0 ? (
          <EmptyState
            title="لا توجد مستويات تعليمية مسجلة"
            description="لم يتم العثور على مستويات تعليمية نشطة في قاعدة البيانات حالياً."
            actionLabel="إعادة التحميل"
            onAction={() => void fetchLevels()}
          />
        ) : (
          <PortalTable
            headers={['رمز المستوى', 'الترتيب', 'العنوان (عربي / إنجليزي)', 'عدد الكورسات', 'الحالة']}
          >
            {levels.map((lvl) => (
              <tr key={lvl.id} className="border-b border-portal-border hover:bg-portal-elevated/60 transition-colors">
                <td dir="ltr" className="py-3 px-4 font-mono text-xs text-amber-400 font-bold">
                  {lvl.code}
                </td>
                <td dir="ltr" className="py-3 px-4 font-mono text-xs text-portal-ink font-semibold">
                  {lvl.sortOrder}
                </td>
                <td className="py-3 px-4 text-xs text-portal-ink">
                  <div className="font-medium">{lvl.titleAr}</div>
                  <div dir="ltr" className="text-portal-muted font-mono text-[11px]">
                    {lvl.titleEn}
                  </div>
                </td>
                <td className="py-3 px-4 text-xs text-portal-ink font-semibold">
                  <span dir="ltr" className="font-mono">{lvl.activeCoursesCount}</span> كورس
                </td>
                <td className="py-3 px-4">
                  <StatusBadge status={lvl.status} />
                </td>
              </tr>
            ))}
          </PortalTable>
        )}
      </PortalCard>
    </div>
  );
}
