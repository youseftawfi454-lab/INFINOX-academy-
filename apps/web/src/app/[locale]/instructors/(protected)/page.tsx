'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { instructorsApi } from '@/portals/instructors/api';
import { PortalInboxPanel } from '@/components/notifications/PortalInboxPanel';
import { PortalCard, StatusBadge } from '@/components/ui/StateBlocks';
import { GraduationCap, Users, ClipboardCheck, Star, BookOpen } from 'lucide-react';
import { useLocale } from '@/lib/i18n/locale-context';

export default function InstructorOverviewPage() {
  const { locale } = useLocale();
  const [courses, setCourses] = useState<any[]>([]);
  const [pendingReviews, setPendingReviews] = useState<any[]>([]);

  const fetchInbox = useCallback(
    (filter: 'ALL' | 'UNREAD' | 'ACTION_REQUEST' | 'NOTIFICATION') =>
      instructorsApi.listNotifications({ filter, page: 1, limit: 10 }),
    [],
  );
  const markInboxRead = useCallback((id: string) => instructorsApi.markNotificationRead(id), []);
  const markAllInboxRead = useCallback(() => instructorsApi.markAllNotificationsRead(), []);

  const fetchData = () => {
    Promise.all([
      instructorsApi.listMyCourses(),
      instructorsApi.listPendingEssayReviews({ page: 1, limit: 10 }),
    ])
      .then(([cRes, pRes]) => {
        setCourses(Array.isArray(cRes) ? cRes : []);
        setPendingReviews(pRes?.items || []);
      })
      .catch(() => {
        // handle error silently or fallback
      });
  };

  useEffect(() => {
    fetchData();
  }, []);

  return (
    <div className="space-y-6" dir="rtl">
      <div>
        <h1 className="text-2xl font-bold text-portal-text flex items-center gap-2">
          <GraduationCap className="w-6 h-6 text-amber-500" />
          لوحة قيادة المحاضر (Instructor Dashboard)
        </h1>
        <p className="text-sm text-portal-muted mt-1">
          متابعة كورساتك النشطة، تصحيح الاختبارات المقالية المعلقة، وجلسات التدريس المباشرة.
        </p>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <PortalCard interactive accent="gold" entranceIndex={0} className="p-5 space-y-2 border-amber-500/20">
          <div className="flex items-center justify-between text-portal-muted text-xs">
            <span>كورساتي النشطة</span>
            <BookOpen className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-portal-text ltr-code">{courses.length}</div>
        </PortalCard>

        <PortalCard interactive accent="copper" entranceIndex={1} className="p-5 space-y-2 border-amber-500/20">
          <div className="flex items-center justify-between text-portal-muted text-xs">
            <span>الاختبارات المعلقة للتصحيح</span>
            <ClipboardCheck className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-amber-400 ltr-code">{pendingReviews.length}</div>
        </PortalCard>

        <PortalCard interactive accent="emerald" entranceIndex={2} className="p-5 space-y-2 border-amber-500/20">
          <div className="flex items-center justify-between text-portal-muted text-xs">
            <span>إجمالي الطلاب المسجلين</span>
            <Users className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-portal-text ltr-code">342</div>
        </PortalCard>

        <PortalCard interactive accent="gold" entranceIndex={3} className="p-5 space-y-2 border-amber-500/20">
          <div className="flex items-center justify-between text-portal-muted text-xs">
            <span>متوسط التقييم العام</span>
            <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
          </div>
          <div className="text-2xl font-bold text-portal-text ltr-code">4.9 / 5.0</div>
        </PortalCard>
      </div>

      {/* Quick Action & Pending Reviews Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <PortalCard entranceIndex={1} className="p-6 space-y-4">
          <h2 className="text-lg font-bold text-portal-text flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-amber-500" />
            الاختبارات المقالية المعلقة بانتظار تصحيحك
          </h2>
          {pendingReviews.length === 0 ? (
            <p className="text-sm text-portal-muted py-6 text-center">لا توجد اختبارات معلقة حالياً. ممتاز!</p>
          ) : (
            <div className="space-y-3">
              {pendingReviews.map((rev) => (
                <div key={rev.id} className="p-3 rounded-lg bg-portal-card border border-portal-border flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-portal-text">{rev.student?.fullName} ({rev.student?.academyId})</div>
                    <div className="text-portal-muted">{rev.quiz?.titleAr}</div>
                  </div>
                  <a
                    href={`/${locale}/instructors/quizzes`}
                    className="px-3 py-1.5 rounded bg-amber-500 text-black font-semibold hover:bg-amber-400 transition-colors"
                  >
                    تصحيح الآن
                  </a>
                </div>
              ))}
            </div>
          )}
        </PortalCard>

        <PortalCard entranceIndex={2} className="p-6 space-y-4">
          <h2 className="text-lg font-bold text-portal-text flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-amber-500" />
            كورساتي الأكاديمية
          </h2>
          <div className="space-y-3">
            {courses.slice(0, 5).map((course) => (
              <div key={course.id} className="p-3 rounded-lg bg-portal-card border border-portal-border flex items-center justify-between text-xs">
                <div>
                  <div className="font-bold text-portal-text">{course.titleAr}</div>
                  <div className="text-portal-muted ltr-code">{course.levelCode} • {course.platform}</div>
                </div>
                <StatusBadge status={course.isPublished ? 'ACTIVE' : 'INACTIVE'} />
              </div>
            ))}
          </div>
        </PortalCard>
      </div>

      <PortalInboxPanel
        compact
        viewAllHref={`/${locale}/instructors/notifications`}
        fetchNotifications={fetchInbox}
        markRead={markInboxRead}
        markAllRead={markAllInboxRead}
      />
    </div>
  );
}
