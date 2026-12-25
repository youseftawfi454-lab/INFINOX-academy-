'q-disable-ssr';
'use client';

import React, { useEffect, useState } from 'react';
import { instructorsApi } from '@/portals/instructors/api';
import type {
  InstructorCourseRecord,
  InstructorReviewRecord,
} from '@/portals/instructors/types';
import {
  PortalCard,
  StatusBadge,
} from '@/components/ui/StateBlocks';
import {
  Star,
  BookOpen,
  User,
  Radio,
  MessageCircle,
} from 'lucide-react';
import { useLocale } from '@/lib/i18n/locale-context';

export default function InstructorReviewsPage() {
  const { locale } = useLocale();
  const [courses, setCourses] = useState<InstructorCourseRecord[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const [data, setData] = useState<{
    averageRating: number;
    totalRatings: number;
    distribution: Record<number, number>;
    reviews: InstructorReviewRecord[];
  }>({
    averageRating: 0,
    totalRatings: 0,
    distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    reviews: [],
  });

  const fetchCourses = () => {
    instructorsApi
      .listMyCourses()
      .then((res) => {
        setCourses(res || []);
      })
      .catch(() => {});
  };

  const fetchReviews = () => {
    instructorsApi
      .listMyApprovedReviews({ courseId: selectedCourseId || undefined })
      .then((res) => {
        // Enforce client-side check as defense-in-depth: display strictly APPROVED reviews
        const approvedOnly = (res?.reviews || []).filter(
          (r) => !r.status || r.status === 'APPROVED',
        );
        setData({
          averageRating: res?.averageRating ?? 0,
          totalRatings: res?.totalRatings ?? approvedOnly.length,
          distribution: res?.distribution ?? { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
          reviews: approvedOnly,
        });
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'فشل تحميل تقييمات الطلاب المعتمدة.');
      });
  };

  useEffect(() => {
    fetchCourses();
  }, []);

  useEffect(() => {
    fetchReviews();
  }, [selectedCourseId]);

  const renderStars = (rating: number) => {
    return (
      <div className="flex items-center gap-0.5" dir="ltr">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            className={`w-4 h-4 ${
              star <= Math.round(rating)
                ? 'text-amber-400 fill-amber-400'
                : 'text-portal-border fill-transparent'
            }`}
          />
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-portal-text flex items-center gap-2">
            <Star className="w-6 h-6 text-amber-500 fill-amber-500" />
            تقييمات الطلاب ومؤشرات الأداء الأكاديمي (Performance & Reviews)
          </h1>
          <p className="text-sm text-portal-muted mt-1">
            نظرة عامة على متوسط تقييم الطلاب المعتمد، توزيع النجوم، والآراء التعليمية على الكورسات والجلسات الحية.
          </p>
        </div>
        <div className="w-full md:w-64">
          <select
            value={selectedCourseId}
            onChange={(e) => setSelectedCourseId(e.target.value)}
            className="w-full rounded-cta border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
          >
            <option value="">جميع الكورسات وجلسات التداول</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.titleAr} ({c.titleEn})
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* KPI Overview Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Overall Rating Card */}
        <PortalCard className="p-6 flex flex-col items-center justify-center text-center space-y-2 border-amber-500/20">
          <span className="text-xs font-semibold text-portal-muted">المعدل العام للتقييمات</span>
          <div className="text-4xl font-extrabold text-amber-400 ltr-code">
            {Number(data.averageRating || 0).toFixed(1)}
          </div>
          {renderStars(data.averageRating || 0)}
          <span className="text-xs text-portal-muted mt-1">
            بناءً على <strong className="text-portal-text ltr-code">{data.totalRatings}</strong> تقييماً معتمداً
          </span>
        </PortalCard>

        {/* 5-Star Distribution Breakdown */}
        <PortalCard className="p-6 md:col-span-2 space-y-2.5">
          <span className="text-xs font-bold text-portal-text block mb-1">
            توزيع النجوم (Star Distribution):
          </span>
          {[5, 4, 3, 2, 1].map((stars) => {
            const count = data.distribution?.[stars] || 0;
            const pct = data.totalRatings > 0 ? Math.round((count / data.totalRatings) * 100) : 0;
            return (
              <div key={stars} className="flex items-center gap-3 text-xs">
                <span className="w-12 text-portal-muted font-semibold flex items-center gap-1 ltr-code">
                  {stars} <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                </span>
                <div className="flex-1 h-2 rounded-full bg-portal-elevated overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-500 to-amber-400 rounded-full transition-all duration-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="w-16 text-end text-portal-muted ltr-code">
                  {count} ({pct}%)
                </span>
              </div>
            );
          })}
        </PortalCard>
      </div>

      {/* Approved Reviews List */}
      <PortalCard className="p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-portal-border pb-3">
          <h2 className="text-lg font-bold text-portal-text flex items-center gap-2">
            <MessageCircle className="w-5 h-5 text-amber-500" />
            التقييمات المعتمدة من الإدارة (APPROVED Reviews Only)
          </h2>
          <span className="text-xs text-portal-muted">
            عرض {data.reviews.length} تقييم معتمد
          </span>
        </div>

        {data.reviews.length === 0 ? (
          <div className="py-12 text-center text-portal-muted">
            <Star className="w-8 h-8 text-amber-500 mx-auto mb-2 opacity-50" />
            <p className="text-sm font-semibold text-portal-text">لا توجد تقييمات معتمدة لهذا الفلتر حالياً.</p>
            <p className="text-xs mt-1">
              التقييمات التي يكتبها الطلاب تخضع لسياسة الجودة وتظهر هنا فور اعتمادها من المشرف الأكاديمي.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {data.reviews.map((rev) => (
              <div
                key={rev.id}
                className="p-4 rounded-xl border border-portal-border bg-portal-card hover:bg-portal-card-hover transition-colors space-y-2.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 font-bold text-xs">
                      <User className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-bold text-xs text-portal-text">
                        {rev.student?.fullName || 'طالب الأكاديمية'}
                      </div>
                      <div className="text-[11px] text-portal-muted ltr-code">
                        {rev.student?.academyId}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    {renderStars(rev.rating)}
                    <span className="text-xs text-portal-muted ltr-code">
                      {new Date(rev.createdAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </span>
                    <StatusBadge status="APPROVED" label="معتمد" />
                  </div>
                </div>

                {/* Course / Live Session context */}
                {(rev.course || rev.liveSession) && (
                  <div className="text-xs text-amber-400 flex items-center gap-1.5">
                    {rev.course ? (
                      <>
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>الكورس: {rev.course.titleAr || rev.course.titleEn}</span>
                      </>
                    ) : (
                      <>
                        <Radio className="w-3.5 h-3.5" />
                        <span>الجلسة الحية: {rev.liveSession?.titleAr || rev.liveSession?.titleEn}</span>
                      </>
                    )}
                  </div>
                )}

                {/* Comment */}
                {rev.comment && (
                  <p className="text-xs text-portal-text bg-portal-bg p-3 rounded-lg border border-portal-border leading-relaxed">
                    {rev.comment}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </PortalCard>
    </div>
  );
}
