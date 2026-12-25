'q-disable-ssr'
'use client';

import React, { useEffect, useState } from 'react';
import { administrationApi } from '@/portals/administration/api';
import { PortalCard, PortalTable, StatusBadge } from '@/components/ui/StateBlocks';
import { Layers, RefreshCw } from 'lucide-react';

export default function AdminLevelsPage() {
  const [levels, setLevels] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  const fetchLevels = () => {
    Promise.resolve([
      { code: 'LEVEL_01', order: 1, titleAr: 'المستوى 01: أساسيات التداول', titleEn: 'Level 01: Trading Foundations', activeCourses: 4, status: 'ACTIVE' },
      { code: 'LEVEL_02', order: 2, titleAr: 'المستوى 02: التحليل الفني والأساسي', titleEn: 'Level 02: Technical & Fundamental Analysis', activeCourses: 6, status: 'ACTIVE' },
      { code: 'LEVEL_03', order: 3, titleAr: 'المستوى 03: استراتيجيات التداول المتقدمة', titleEn: 'Level 03: Advanced Trading Strategies', activeCourses: 5, status: 'ACTIVE' },
      { code: 'LEVEL_04', order: 4, titleAr: 'المستوى 04: إدارة المخاطر وتداول المؤسسات', titleEn: 'Level 04: Risk Management & Institutional Trading', activeCourses: 3, status: 'ACTIVE' },
    ])
      .then((res) => {
        setLevels(res);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load educational levels.');
      });
  };

  useEffect(() => {
    fetchLevels();
  }, []);

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-portal-text flex items-center gap-2">
            <Layers className="w-6 h-6 text-amber-500" />
            إدارة المستويات التعليمية الأربعة (01–04)
          </h1>
          <p className="text-sm text-portal-muted mt-1">
            تنظيم تدرج الطالب الأكاديمي، ترتيب المسارات، ومراقبة تفعيل المستويات عبر البوابات الثلاث.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
          {error}
        </div>
      )}

      <PortalCard className="p-6 space-y-4">
        <PortalTable
          headers={['رمز المستوى', 'الترتيب', 'العنوان (عربي / إنجليزي)', 'عدد الكورسات النشطة', 'الحالة']}
        >
          {levels.map((lvl) => (
            <tr key={lvl.code} className="border-b border-portal-border hover:bg-portal-card-hover transition-colors">
              <td className="py-3 px-4 ltr-code text-xs text-amber-400 font-bold">{lvl.code}</td>
              <td className="py-3 px-4 ltr-code text-xs text-portal-text font-semibold">{lvl.order}</td>
              <td className="py-3 px-4 text-xs text-portal-text">
                <div className="font-medium">{lvl.titleAr}</div>
                <div className="text-portal-muted ltr-code text-[11px]">{lvl.titleEn}</div>
              </td>
              <td className="py-3 px-4 ltr-code text-xs text-portal-text font-semibold">{lvl.activeCourses} كورس</td>
              <td className="py-3 px-4">
                <StatusBadge status={lvl.status} />
              </td>
            </tr>
          ))}
        </PortalTable>
      </PortalCard>
    </div>
  );
}
