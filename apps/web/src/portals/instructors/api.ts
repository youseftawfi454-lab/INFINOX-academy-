import { createPortalHttpClient } from '@/portals/shared/portal-http-client';
import type { PaginatedResponse } from '@/lib/api/types';
import type {
  InstructorContractSummaryRecord,
  InstructorCourseRecord,
  InstructorLiveSessionRecord,
  InstructorProfileRecord,
  InstructorQuizAttemptReviewRecord,
  InstructorQuizDetailRecord,
  InstructorReviewRecord,
  InstructorStudentRecord,
  InstructorSupportTicketRecord,
  StudentQuestionRecord,
} from './types';

export const instructorHttpClient = createPortalHttpClient('INSTRUCTORS');

function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      sp.set(k, String(v).trim());
    }
  });
  const encoded = sp.toString();
  return encoded ? `?${encoded}` : '';
}

export const instructorsApi = {
  getProfile: () => instructorHttpClient.request<InstructorProfileRecord>('/instructors/me/profile'),

  getMySummary: (search?: string) =>
    instructorHttpClient.request<import('@/portals/administration/types').Instructor360Analytics>(
      `/instructors/me/summary${qs({ search })}`,
    ),

  updateProfile: (payload: { specialtyAr?: string; specialtyEn?: string; bioAr?: string; bioEn?: string }) =>
    instructorHttpClient.request<InstructorProfileRecord>('/instructors/me/profile', {
      method: 'PATCH',
      body: payload,
    }),

  listMyCourses: () => instructorHttpClient.request<InstructorCourseRecord[]>('/instructors/me/courses'),

  getCourseDetail: (courseId: string) =>
    instructorHttpClient.request<InstructorCourseRecord>(`/instructors/me/courses/${encodeURIComponent(courseId)}`),

  createCourse: (payload: any) =>
    instructorHttpClient.request<InstructorCourseRecord>('/courses', {
      method: 'POST',
      body: payload,
    }),

  updateCourse: (courseId: string, payload: any) =>
    instructorHttpClient.request<InstructorCourseRecord>(`/courses/${encodeURIComponent(courseId)}`, {
      method: 'PATCH',
      body: payload,
    }),

  addModule: (courseId: string, payload: { titleAr: string; titleEn: string; orderIndex: number }) =>
    instructorHttpClient.request<any>(`/courses/${encodeURIComponent(courseId)}/modules`, {
      method: 'POST',
      body: payload,
    }),

  addLesson: (
    moduleId: string,
    payload: {
      titleAr: string;
      titleEn: string;
      orderIndex: number;
      durationMinutes: number;
      isPreview: boolean;
      videoAssetId?: string;
      pdfAssetKey?: string;
      watermarkEnabled?: boolean;
    },
  ) =>
    instructorHttpClient.request<any>(`/courses/modules/${encodeURIComponent(moduleId)}/lessons`, {
      method: 'POST',
      body: payload,
    }),

  // Quizzes & Builder
  listMyQuizzes: () =>
    instructorHttpClient.request<InstructorQuizDetailRecord[]>('/instructors/me/quizzes'),

  createQuiz: (payload: {
    courseId: string;
    titleAr: string;
    titleEn: string;
    durationMinutes: number;
    passingScorePct: number;
    maxAttempts: number;
    shuffleQuestions: boolean;
    shuffleChoices: boolean;
  }) =>
    instructorHttpClient.request<InstructorQuizDetailRecord>('/quizzes', {
      method: 'POST',
      body: payload,
    }),

  getQuizDetail: (quizId: string) =>
    instructorHttpClient.request<InstructorQuizDetailRecord>(`/quizzes/${encodeURIComponent(quizId)}`),

  updateQuiz: (quizId: string, payload: Partial<InstructorQuizDetailRecord>) =>
    instructorHttpClient.request<InstructorQuizDetailRecord>(`/quizzes/${encodeURIComponent(quizId)}`, {
      method: 'PATCH',
      body: payload,
    }),

  addQuizQuestion: (quizId: string, payload: any) =>
    instructorHttpClient.request<any>(`/quizzes/${encodeURIComponent(quizId)}/questions`, {
      method: 'POST',
      body: payload,
    }),

  deleteQuizQuestion: (quizId: string, questionId: string) =>
    instructorHttpClient.request<{ deleted: boolean }>(
      `/quizzes/${encodeURIComponent(quizId)}/questions/${encodeURIComponent(questionId)}`,
      { method: 'DELETE' },
    ),

  listPendingEssayReviews: (query?: { page?: number; limit?: number }) =>
    instructorHttpClient.request<PaginatedResponse<InstructorQuizAttemptReviewRecord>>(
      `/quizzes/attempts/pending-review${qs({ page: query?.page ?? 1, limit: query?.limit ?? 20 })}`,
    ),

  gradeQuizAttempt: (
    attemptId: string,
    payload: { grades: Array<{ questionId: string; scoreAwarded: number; feedback?: string }> },
  ) =>
    instructorHttpClient.request<{ graded: boolean }>(
      `/quizzes/attempts/${encodeURIComponent(attemptId)}/grade`,
      { method: 'POST', body: payload },
    ),

  // Live Sessions
  listMyLiveSessions: () =>
    instructorHttpClient.request<InstructorLiveSessionRecord[]>('/instructors/me/live-sessions'),

  createLiveSession: (payload: {
    titleAr: string;
    titleEn: string;
    descriptionAr?: string;
    descriptionEn?: string;
    startAt: string;
    durationMinutes: number;
    maxSeats: number;
    requiredTierCode: string;
  }) =>
    instructorHttpClient.request<InstructorLiveSessionRecord>('/live-sessions', {
      method: 'POST',
      body: payload,
    }),

  recordAttendance: (
    sessionId: string,
    payload: { studentId: string; attendanceStatus: 'PRESENT' | 'ABSENT' | 'LATE' },
  ) =>
    instructorHttpClient.request<{ recorded: boolean }>(
      `/live-sessions/${encodeURIComponent(sessionId)}/attendance`,
      { method: 'POST', body: payload },
    ),

  linkLiveRecording: (sessionId: string, payload: { videoAssetId: string }) =>
    instructorHttpClient.request<{ linked: boolean }>(
      `/live-sessions/${encodeURIComponent(sessionId)}/recording`,
      { method: 'POST', body: payload },
    ),

  // Q&A
  listStudentQuestions: (query?: { courseId?: string; status?: string }) =>
    instructorHttpClient.request<StudentQuestionRecord[]>(
      `/instructors/me/qa${qs({ courseId: query?.courseId, status: query?.status })}`,
    ),

  replyStudentQuestion: (questionId: string, payload: { answerText: string }) =>
    instructorHttpClient.request<StudentQuestionRecord>(
      `/instructors/me/qa/${encodeURIComponent(questionId)}/reply`,
      { method: 'POST', body: payload },
    ),

  resolveStudentQuestion: (questionId: string) =>
    instructorHttpClient.request<{ resolved: boolean }>(
      `/instructors/me/qa/${encodeURIComponent(questionId)}/resolve`,
      { method: 'POST' },
    ),

  // Reviews
  listMyApprovedReviews: (query?: { courseId?: string }) =>
    instructorHttpClient.request<{
      averageRating: number;
      totalRatings: number;
      distribution: Record<number, number>;
      reviews: InstructorReviewRecord[];
    }>(`/instructors/me/reviews${qs({ courseId: query?.courseId })}`),

  // Students
  listMyStudents: (query?: { courseId?: string; search?: string }) =>
    instructorHttpClient.request<InstructorStudentRecord[]>(
      `/instructors/me/students${qs({ courseId: query?.courseId, search: query?.search })}`,
    ),

  // Support
  listMyTickets: () =>
    instructorHttpClient.request<InstructorSupportTicketRecord[]>('/instructors/me/support/tickets'),

  createSupportTicket: (payload: {
    subject: string;
    priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
    category: string;
    message: string;
  }) =>
    instructorHttpClient.request<InstructorSupportTicketRecord>('/instructors/me/support/tickets', {
      method: 'POST',
      body: payload,
    }),

  replySupportTicket: (ticketId: string, payload: { message: string }) =>
    instructorHttpClient.request<any>(
      `/instructors/me/support/tickets/${encodeURIComponent(ticketId)}/messages`,
      { method: 'POST', body: payload },
    ),

  // Security & Contract
  getContractSummary: () =>
    instructorHttpClient.request<InstructorContractSummaryRecord>('/instructors/me/contract'),

  logoutAllSessions: () =>
    instructorHttpClient.request<{ revoked: boolean }>('/auth/portals/instructors/logout-all', {
      method: 'POST',
    }),

  changeOwnPassword: (payload: { currentPassword: string; newPassword: string }) =>
    instructorHttpClient.request<{ changed: boolean; revokedOtherSessions: number }>(
      '/auth/change-password',
      {
        method: 'POST',
        body: payload,
      },
    ),

  listNotifications: (query?: {
    filter?: 'ALL' | 'UNREAD' | 'ACTION_REQUEST' | 'NOTIFICATION';
    page?: number;
    limit?: number;
  }) =>
    instructorHttpClient.request<{
      items: Array<{
        id: string;
        kind: 'NOTIFICATION' | 'ACTION_REQUEST';
        type: string;
        titleAr: string;
        titleEn: string;
        bodyAr: string;
        bodyEn: string;
        actionPath: string | null;
        readAt: string | null;
        createdAt: string;
      }>;
      unreadCount: number;
      pendingActionCount: number;
    }>(
      `/engagement/notifications/me${qs({
        filter: query?.filter ?? 'ALL',
        page: query?.page ?? 1,
        limit: query?.limit ?? 30,
      })}`,
    ),

  markNotificationRead: (id: string) =>
    instructorHttpClient.request<{ id: string; readAt: string }>(
      `/engagement/notifications/${encodeURIComponent(id)}/read`,
      { method: 'PATCH' },
    ),

  markAllNotificationsRead: () =>
    instructorHttpClient.request<{ updatedCount: number }>('/engagement/notifications/read-all', {
      method: 'POST',
    }),

  setup2fa: () =>
    instructorHttpClient.request<{
      secret: string;
      otpauthUrl: string;
      qrCodeDataUrl?: string;
    }>('/auth/portals/instructors/2fa/setup', {
      method: 'POST',
    }),

  enable2fa: (code: string) =>
    instructorHttpClient.request<{
      enabled: boolean;
      recoveryCodes: string[];
    }>('/auth/portals/instructors/2fa/enable', {
      method: 'POST',
      body: { code },
    }),

  getPushPublicKey: () =>
    instructorHttpClient.request<{ configured: boolean; publicKey: string | null }>(
      '/engagement/push/public-key',
    ),

  getPushStatus: () =>
    instructorHttpClient.request<{ configured: boolean; activeDevicesCount: number }>(
      '/engagement/push/status',
    ),

  subscribePush: (payload: { endpoint: string; keys: { p256dh: string; auth: string } }) =>
    instructorHttpClient.request<{ subscribed: boolean }>('/engagement/push/subscribe', {
      method: 'POST',
      body: payload,
    }),

  unsubscribePush: (endpoint: string) =>
    instructorHttpClient.request<{ unsubscribed: boolean }>('/engagement/push/unsubscribe', {
      method: 'POST',
      body: { endpoint },
    }),

  disable2fa: (code: string) =>
    instructorHttpClient.request<{
      disabled: boolean;
    }>('/auth/portals/instructors/2fa/disable', {
      method: 'POST',
      body: { code },
    }),
};
