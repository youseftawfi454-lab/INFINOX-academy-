'q-disable-ssr';
'use client';

import React, { useEffect, useState } from 'react';
import { instructorsApi } from '@/portals/instructors/api';
import type {
  InstructorCourseRecord,
  InstructorStudentRecord,
} from '@/portals/instructors/types';
import {
  PortalCard,
  PortalTable,
  PortalInput,
} from '@/components/ui/StateBlocks';
import {
  Users,
  Search,
  Award,
  GraduationCap,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { useLocale } from '@/lib/i18n/locale-context';

export default function InstructorStudentsPage() {
  const { locale } = useLocale();
  const [students, setStudents] = useState<InstructorStudentRecord[]>([]);
  const [courses, setCourses] = useState<InstructorCourseRecord[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState<string | null>(null);

  const fetchCourses = () => {
    instructorsApi
      .listMyCourses()
      .then((res) => {
        setCourses(res || []);
      })
      .catch(() => {});
  };

  const fetchStudents = () => {
    instructorsApi
      .listMyStudents({
        courseId: selectedCourseId || undefined,
        search: searchQuery.trim() || undefined,
      })
      .then((res) => {
        setStudents(res || []);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'فشل تحميل تقارير وبيانات الطلاب.');
      });
  };

  useEffect(() => {
    fetchCourses();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchStudents();
    }, 250);
    return () => clearTimeout(timer);
  }, [selectedCourseId, searchQuery]);

  const totalCompleted = students.filter((s) => s.completedCoursesCount > 0).length;
  const avgPerformance =
    students.length > 0
      ? Math.round(
          students.reduce((acc, s) => acc + (s.averageQuizScorePct || 0), 0) / students.length,
        )
      : 0;

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-portal-text flex items-center gap-2">
            <Users className="w-6 h-6 text-amber-500" />
            تقارير ومتابعة الطلاب (Student Progress & Retention)
          </h1>
          <p className="text-sm text-portal-muted mt-1">
            متابعة تقدم الطلاب المسجلين في كورساتك، نسب الإنجاز، نتائج الاختبارات، وإصدار شهادات التخرج.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <PortalCard className="p-5 space-y-1 border-amber-500/20">
          <span className="text-xs text-portal-muted font-medium flex items-center gap-1.5">
            <Users className="w-4 h-4 text-amber-500" />
            إجمالي الطلاب المسجلين بكورساتك
          </span>
          <p className="text-2xl font-extrabold text-portal-text ltr-code">{students.length}</p>
        </PortalCard>

        <PortalCard className="p-5 space-y-1 border-emerald-500/20">
          <span className="text-xs text-portal-muted font-medium flex items-center gap-1.5">
            <GraduationCap className="w-4 h-4 text-emerald-400" />
            الطلاب الذين أتموا كورساً على الأقل
          </span>
          <p className="text-2xl font-extrabold text-emerald-400 ltr-code">{totalCompleted}</p>
        </PortalCard>

        <PortalCard className="p-5 space-y-1 border-amber-500/20">
          <span className="text-xs text-portal-muted font-medium flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-amber-500" />
            متوسط درجات الطلاب في الاختبارات
          </span>
          <p className="text-2xl font-extrabold text-amber-400 ltr-code">{avgPerformance}%</p>
        </PortalCard>
      </div>

      {/* Filter & Privacy Notice */}
      <PortalCard className="p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="relative">
            <Search className="absolute right-3 top-2.5 w-4 h-4 text-portal-muted pointer-events-none" />
            <PortalInput
              placeholder="البحث باسم الطالب أو المعرف الأكاديمي..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pr-9"
            />
          </div>

          <div>
            <select
              value={selectedCourseId}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              className="w-full rounded-cta border border-portal-border bg-portal-input px-3 py-2 text-xs text-portal-ink focus:border-gold-cta focus:outline-none"
            >
              <option value="">جميع الكورسات الأكاديمية</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.titleAr} ({c.titleEn})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Strict Data Privacy Banner */}
        <div className="p-2.5 rounded-lg bg-portal-accentSurface border border-amber-500/20 text-[11px] text-portal-muted flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            <strong>حماية الخصوصية:</strong> تقتصر هذه البيانات على المعلومات التعليمية الأكاديمية فقط لطلاب كورساتك (محظور تماماً عرض وثائق KYC أو كلمات مرور التداول أو الحسابات المالية).
          </span>
        </div>
      </PortalCard>

      {/* Students Table */}
      <PortalCard className="p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-portal-text flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-amber-500" />
            سجل الطلاب ونتائج التقدم الأكاديمي
          </h2>
          <span className="text-xs text-portal-muted">
            عرض {students.length} طالب
          </span>
        </div>

        {students.length === 0 ? (
          <div className="py-12 text-center text-portal-muted">
            <Users className="w-8 h-8 text-amber-500 mx-auto mb-2 opacity-50" />
            <p className="text-sm font-semibold text-portal-text">لا توجد سجلات طلاب مطابقة للبحث.</p>
            <p className="text-xs mt-1">عند تسجيل الطلاب في كورساتك وبدء المشاهدة سيظهر تقدمهم هنا تلقائياً.</p>
          </div>
        ) : (
          <PortalTable
            headers={[
              'الطالب والمعرف الأكاديمي',
              'الكورسات المسجلة',
              'الكورسات المكتملة',
              'متوسط درجات الاختبارات',
              'شهادة التخرج',
              'آخر نشاط',
            ]}
          >
            {students.map((student) => (
              <tr
                key={student.userId}
                className="border-b border-portal-border hover:bg-portal-card-hover transition-colors"
              >
                <td className="py-3 px-4 font-medium text-portal-text text-xs">
                  <div className="font-bold">{student.fullName}</div>
                  <div className="text-[11px] text-portal-muted ltr-code">
                    {student.academyId}
                  </div>
                </td>
                <td className="py-3 px-4 text-xs ltr-code font-semibold text-portal-text">
                  {student.enrolledCoursesCount} كورس
                </td>
                <td className="py-3 px-4 text-xs ltr-code font-semibold text-emerald-400">
                  {student.completedCoursesCount} مكتمل
                </td>
                <td className="py-3 px-4 text-xs ltr-code font-bold">
                  <span
                    className={
                      student.averageQuizScorePct >= 70
                        ? 'text-emerald-400'
                        : 'text-amber-400'
                    }
                  >
                    {student.averageQuizScorePct}%
                  </span>
                </td>
                <td className="py-3 px-4 text-xs">
                  {student.hasCertificate ? (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-400 flex items-center gap-1 w-fit">
                      <Award className="w-3.5 h-3.5" />
                      مؤهل وحاصل على الشهادة
                    </span>
                  ) : (
                    <span className="text-portal-muted text-[11px] italic">قيد الدراسة</span>
                  )}
                </td>
                <td className="py-3 px-4 text-xs text-portal-muted ltr-code">
                  {student.lastActiveAt
                    ? new Date(student.lastActiveAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })
                    : '—'}
                </td>
              </tr>
            ))}
          </PortalTable>
        )}
      </PortalCard>
    </div>
  );
}
