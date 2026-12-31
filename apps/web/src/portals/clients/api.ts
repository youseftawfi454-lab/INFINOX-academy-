import { createPortalHttpClient } from '@/portals/shared/portal-http-client';
import type { AuthSessionResponse, UserRoleCode } from '@/lib/api/types';
import type {
  ActiveVideoSessionItem,
  BookListItem,
  BookSignedAccessResponse,
  ClientAchievementsResponse,
  ClientAnnouncementRecord,
  ClientCertificateDownloadResponse,
  ClientCertificateRecord,
  ClientCourseDetail,
  ClientCourseLevel,
  ClientCourseListItem,
  ClientCourseReviewRecord,
  ClientCourseReviewState,
  ClientFxboSsoCallbackResponse,
  ClientFxboStatusResponse,
  ClientFxboUpgradeResponse,
  ClientKycStatusResponse,
  ClientLiveSessionJoinTokenResponse,
  ClientLoyaltyOverview,
  ClientMfaEnableResponse,
  ClientMfaSetupResponse,
  ClientProfileRecord,
  ClientPublicReviewsResponse,
  ClientQuizStartResponse,
  ClientQuizSubmitResponse,
  ClientRegisterPayload,
  ClientStudentQuestionRecord,
  ClientSupportTicketRecord,
  ClientTradingAccountSubtype,
  ClientTradingPlatform,
  FxboAccountOpeningResponse,
  FxboSsoInitiateResponse,
  LessonNoteItem,
  LiveSessionItem,
  MarketInsightsSnapshot,
  PaginatedResponse,
  PlaybackSessionResponse,
  SupportAttachmentPayload,
  SupportTicketPriority,
  TradingCalculationLogItem,
  TradingCalculationResult,
  TradingToolCurrency,
  TradingToolTypeCode,
} from './types';

export const clientHttpClient = createPortalHttpClient('CLIENTS');

export const CLIENT_PORTAL_ALLOWED_ROLES: UserRoleCode[] = ['STUDENT'];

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

export function buildClientRegisterRequest(payload: ClientRegisterPayload) {
  return {
    fullName: payload.fullName.trim(),
    email: payload.email.trim().toLowerCase(),
    password: payload.password,
    preferredLocale: payload.preferredLocale,
    certificateDisplayMode: payload.certificateDisplayMode ?? 'FULL_NAME',
    clientMode: 'web' as const,
  };
}

export const clientsApi = {
  // Authentication (strictly CLIENTS portal)
  register: (payload: ClientRegisterPayload) =>
    clientHttpClient.request<AuthSessionResponse>('/auth/portals/clients/register', {
      method: 'POST',
      body: buildClientRegisterRequest(payload),
      skipAuthRefresh: true,
    }),

  forgotPassword: (email: string) =>
    clientHttpClient.request<{ message?: string }>('/auth/forgot-password', {
      method: 'POST',
      body: { email },
      skipAuthRefresh: true,
    }),

  // FXBackOffice SSO & Status
  initiateFxboSso: (payload: { locale: 'ar' | 'en'; returnTo: string }) =>
    clientHttpClient.request<FxboSsoInitiateResponse>('/fxbo/sso/initiate', {
      method: 'POST',
      body: payload,
      skipAuthRefresh: true,
    }),

  completeFxboSso: (payload: { code: string; state: string; nonce: string }) =>
    clientHttpClient.request<ClientFxboSsoCallbackResponse>('/fxbo/sso/callback', {
      method: 'POST',
      body: payload,
      skipAuthRefresh: true,
    }),

  getFxboStatus: () =>
    clientHttpClient.request<ClientFxboStatusResponse>('/fxbo/me/status'),

  openFxboAccount: (payload: {
    accountType: 'DEMO' | 'LIVE';
    tradingAccountType?: 'DEMO' | 'STP' | 'ECN' | 'PAMM' | 'SWAP_FREE';
    locale?: 'ar' | 'en';
    preferredPlatform?: ClientTradingPlatform;
    ibPartnerRef?: string;
  }) =>
    clientHttpClient.request<FxboAccountOpeningResponse>('/fxbo/account-opening', {
      method: 'POST',
      body: payload,
    }),

  // KYC concise status
  getMyKyc: () => clientHttpClient.request<ClientKycStatusResponse>('/kyc/me'),

  // Announcements & Loyalty
  listAnnouncements: () =>
    clientHttpClient.request<ClientAnnouncementRecord[]>('/engagement/announcements'),

  getMyLoyalty: (query?: { page?: number; limit?: number }) =>
    clientHttpClient.request<ClientLoyaltyOverview>(
      `/engagement/loyalty/me${qs({ page: query?.page ?? 1, limit: query?.limit ?? 10 })}`,
    ),

  listNotifications: (query?: {
    filter?: 'ALL' | 'UNREAD' | 'ACTION_REQUEST' | 'NOTIFICATION';
    page?: number;
    limit?: number;
  }) =>
    clientHttpClient.request<{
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
    clientHttpClient.request<{ id: string; readAt: string }>(
      `/engagement/notifications/${encodeURIComponent(id)}/read`,
      { method: 'PATCH' },
    ),

  markAllNotificationsRead: () =>
    clientHttpClient.request<{ updatedCount: number }>('/engagement/notifications/read-all', {
      method: 'POST',
    }),

  // Courses, Levels, Lessons, Progress & Notes
  listLevels: () => clientHttpClient.request<ClientCourseLevel[]>('/courses/levels'),

  listCourses: (query?: {
    levelCode?: string;
    requiredTier?: string;
    platform?: ClientTradingPlatform;
    search?: string;
    page?: number;
    limit?: number;
  }) =>
    clientHttpClient.request<PaginatedResponse<ClientCourseListItem>>(
      `/courses${qs({
        levelCode: query?.levelCode,
        requiredTier: query?.requiredTier,
        platform: query?.platform,
        search: query?.search,
        page: query?.page ?? 1,
        limit: query?.limit ?? 20,
      })}`,
    ),

  getCourseDetail: (slug: string) =>
    clientHttpClient.request<ClientCourseDetail>(`/courses/${encodeURIComponent(slug)}`),

  enrollCourse: (courseId: string) =>
    clientHttpClient.request<{ id: string; progressPercent: number }>(
      `/courses/${encodeURIComponent(courseId)}/enroll`,
      { method: 'POST' },
    ),

  updateLessonProgress: (
    lessonId: string,
    payload: {
      watchedSeconds: number;
      lastPositionSeconds: number;
      completionPercent: number;
    },
  ) =>
    clientHttpClient.request<{
      progress: { isCompleted: boolean; completionPercent: number };
      courseProgressPercent: number;
    }>(`/courses/lessons/${encodeURIComponent(lessonId)}/progress`, {
      method: 'POST',
      body: payload,
    }),

  listLessonNotes: (lessonId: string) =>
    clientHttpClient.request<LessonNoteItem[]>(
      `/courses/lessons/${encodeURIComponent(lessonId)}/notes`,
    ),

  createLessonNote: (
    lessonId: string,
    payload: { body: string; timestampSeconds?: number },
  ) =>
    clientHttpClient.request<LessonNoteItem>(
      `/courses/lessons/${encodeURIComponent(lessonId)}/notes`,
      {
        method: 'POST',
        body: payload,
      },
    ),

  deleteLessonNote: (noteId: string) =>
    clientHttpClient.request<{ deleted: boolean }>(
      `/courses/notes/${encodeURIComponent(noteId)}`,
      { method: 'DELETE' },
    ),

  // Student Q&A to Course Instructor
  askQuestion: (payload: { courseId: string; lessonId?: string; questionText: string }) =>
    clientHttpClient.request<ClientStudentQuestionRecord>('/instructors/questions', {
      method: 'POST',
      body: payload,
    }),

  listMyQuestions: (query?: { page?: number; limit?: number; courseId?: string }) =>
    clientHttpClient.request<
      PaginatedResponse<ClientStudentQuestionRecord> | ClientStudentQuestionRecord[]
    >(
      `/instructors/questions/my${qs({
        page: query?.page ?? 1,
        limit: query?.limit ?? 20,
        courseId: query?.courseId,
      })}`,
    ),

  // Books & Protected Watermarked PDF Library
  listBooks: (query?: {
    levelCode?: string;
    requiredTier?: string;
    category?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) =>
    clientHttpClient.request<PaginatedResponse<BookListItem>>(
      `/books${qs({
        levelCode: query?.levelCode,
        requiredTier: query?.requiredTier,
        category: query?.category,
        search: query?.search,
        page: query?.page ?? 1,
        limit: query?.limit ?? 24,
      })}`,
    ),

  getBookAccess: (bookId: string) =>
    clientHttpClient.request<BookSignedAccessResponse>(
      `/books/${encodeURIComponent(bookId)}/access`,
    ),

  // Quizzes & Essay Attempts
  startQuiz: (quizId: string) =>
    clientHttpClient.request<ClientQuizStartResponse>(
      `/quizzes/${encodeURIComponent(quizId)}/start`,
      { method: 'POST' },
    ),

  submitQuiz: (
    attemptId: string,
    payload: {
      answers: Array<{
        questionId: string;
        selectedOptionIds?: string[];
        essayResponse?: string;
      }>;
    },
  ) =>
    clientHttpClient.request<ClientQuizSubmitResponse>(
      `/quizzes/attempts/${encodeURIComponent(attemptId)}/submit`,
      { method: 'POST', body: payload },
    ),

  // Certificates & Privacy Toggle
  listMyCertificates: () =>
    clientHttpClient.request<ClientCertificateRecord[]>('/certificates/me'),

  getCertificateDownload: (certificateId: string) =>
    clientHttpClient.request<ClientCertificateDownloadResponse>(
      `/certificates/${encodeURIComponent(certificateId)}/download`,
    ),

  getMyAchievements: () =>
    clientHttpClient.request<ClientAchievementsResponse>('/certificates/me/achievements'),

  updateCertificateDisplayMode: (mode: 'FULL_NAME' | 'FIRST_NAME_INITIAL') =>
    clientHttpClient.request<{ certificateDisplayMode: 'FULL_NAME' | 'FIRST_NAME_INITIAL' }>(
      '/users/me',
      {
        method: 'PATCH',
        body: { certificateDisplayMode: mode },
      },
    ),

  // Live Sessions & Atomic Booking
  listLiveSessions: () => clientHttpClient.request<LiveSessionItem[]>('/live-sessions'),

  bookLiveSession: (sessionId: string) =>
    clientHttpClient.request<{ status: 'CONFIRMED' | 'WAITLISTED'; waitlistPosition?: number }>(
      `/live-sessions/${encodeURIComponent(sessionId)}/book`,
      { method: 'POST' },
    ),

  cancelLiveSessionBooking: (sessionId: string) =>
    clientHttpClient.request<{ cancelled: boolean }>(
      `/live-sessions/${encodeURIComponent(sessionId)}/book`,
      { method: 'DELETE' },
    ),

  getLiveJoinToken: (sessionId: string) =>
    clientHttpClient.request<ClientLiveSessionJoinTokenResponse>(
      `/live-sessions/${encodeURIComponent(sessionId)}/join-token`,
      { method: 'POST' },
    ),

  // Active Video Sessions & Device Revocation
  listActiveVideoSessions: () =>
    clientHttpClient.request<ActiveVideoSessionItem[]>('/video-sessions/active'),

  revokeVideoSession: (sessionId: string) =>
    clientHttpClient.request<{ revoked: boolean; sessionId: string }>(
      `/video-sessions/${encodeURIComponent(sessionId)}`,
      { method: 'DELETE' },
    ),

  // KYC Self-Sync & FXBO Upgrade / Widget Token
  syncMyKyc: () =>
    clientHttpClient.request<ClientKycStatusResponse>('/kyc/me/sync', { method: 'POST' }),

  requestFxboUpgrade: (payload: {
    targetTradingAccountType: ClientTradingAccountSubtype;
    preferredPlatform?: 'MT4' | 'MT5' | 'WEB';
    locale?: 'ar' | 'en';
  }) =>
    clientHttpClient.request<ClientFxboUpgradeResponse>('/fxbo/account-upgrade', {
      method: 'POST',
      body: payload,
    }),

  getFxboWidgetToken: () =>
    clientHttpClient.request<{ widgetToken: string; expiresAt?: string }>('/fxbo/me/widget-token'),

  // Educational Trading Calculators (strictly save: false unless user explicitly clicks Save)
  calculatePipValue: (payload: {
    symbol: string;
    lotSize: number;
    accountCurrency?: TradingToolCurrency;
    conversionRate?: number;
    contractSize?: number;
    save?: boolean;
    note?: string;
  }) =>
    clientHttpClient.request<TradingCalculationResult<Record<string, number | string>>>(
      '/trading-tools/pip-value',
      { method: 'POST', body: payload },
    ),

  calculateMargin: (payload: {
    symbol: string;
    lotSize: number;
    leverage: number;
    entryPrice: number;
    accountCurrency?: TradingToolCurrency;
    baseToAccountRate?: number;
    contractSize?: number;
    save?: boolean;
    note?: string;
  }) =>
    clientHttpClient.request<TradingCalculationResult<Record<string, number | string>>>(
      '/trading-tools/margin',
      { method: 'POST', body: payload },
    ),

  calculateSpreadCost: (payload: {
    symbol: string;
    lotSize: number;
    spreadPips: number;
    commissionPerLotUsd?: number;
    accountCurrency?: TradingToolCurrency;
    conversionRate?: number;
    save?: boolean;
    note?: string;
  }) =>
    clientHttpClient.request<TradingCalculationResult<Record<string, number | string>>>(
      '/trading-tools/spread-cost',
      { method: 'POST', body: payload },
    ),

  listSavedCalculations: (query?: { toolType?: TradingToolTypeCode; search?: string; page?: number; limit?: number }) =>
    clientHttpClient.request<PaginatedResponse<TradingCalculationLogItem>>(
      `/trading-tools/saved${qs({
        toolType: query?.toolType,
        search: query?.search,
        page: query?.page ?? 1,
        limit: query?.limit ?? 20,
      })}`,
    ),

  deleteSavedCalculation: (id: string) =>
    clientHttpClient.request<{ deleted: boolean; id: string }>(
      `/trading-tools/saved/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    ),

  getMarketInsights: (locale: 'ar' | 'en') =>
    clientHttpClient.request<MarketInsightsSnapshot>(
      `/trading-tools/insights${qs({ locale })}`,
      { skipAuthRefresh: true },
    ),

  // Reviews & Ratings
  listPublicCourseReviews: (courseId: string, page = 1) =>
    clientHttpClient.request<ClientPublicReviewsResponse<ClientCourseReviewRecord>>(
      `/reviews/public/courses/${encodeURIComponent(courseId)}${qs({ page, limit: 20 })}`,
    ),

  createCourseReview: (courseId: string, payload: { rating: number; comment?: string }) =>
    clientHttpClient.request<ClientCourseReviewRecord>(
      `/reviews/courses/${encodeURIComponent(courseId)}`,
      { method: 'POST', body: payload },
    ),

  getMyCourseReview: (courseId: string) =>
    clientHttpClient.request<ClientCourseReviewState>(
      `/reviews/courses/${encodeURIComponent(courseId)}/me`,
    ),

  upsertMyCourseReview: (courseId: string, payload: { rating: number; comment?: string }) =>
    clientHttpClient.request<{ id: string; rating: number; comment: string | null; status: 'PENDING' | 'APPROVED' | 'HIDDEN' }>(
      `/reviews/courses/${encodeURIComponent(courseId)}/me`,
      { method: 'PUT', body: payload },
    ),

  createInstructorRating: (
    instructorId: string,
    payload: { courseId?: string; liveSessionId?: string; rating: number; comment?: string },
  ) =>
    clientHttpClient.request<{ id: string; rating: number; status: string }>(
      `/reviews/instructors/${encodeURIComponent(instructorId)}`,
      { method: 'POST', body: payload },
    ),

  // Support Tickets (5 MiB max, PDF/PNG/JPG/WEBP strictly enforced)
  createSupportTicket: (payload: {
    category: string;
    priority: SupportTicketPriority;
    subject: string;
    message: string;
    attachment?: SupportAttachmentPayload;
  }) =>
    clientHttpClient.request<ClientSupportTicketRecord>('/support/tickets', {
      method: 'POST',
      body: payload,
    }),

  listMySupportTickets: (query?: { status?: string; priority?: string; page?: number; limit?: number }) =>
    clientHttpClient.request<PaginatedResponse<ClientSupportTicketRecord>>(
      `/support/tickets/my${qs({
        status: query?.status,
        priority: query?.priority,
        page: query?.page ?? 1,
        limit: query?.limit ?? 20,
      })}`,
    ),

  getSupportTicket: (ticketId: string) =>
    clientHttpClient.request<ClientSupportTicketRecord>(
      `/support/tickets/${encodeURIComponent(ticketId)}`,
    ),

  getSupportAttachmentUrl: (ticketId: string, messageId: string) =>
    clientHttpClient.request<{ url: string; expiresAt: string }>(
      `/support/tickets/${encodeURIComponent(ticketId)}/messages/${encodeURIComponent(messageId)}/attachment`,
    ),

  replySupportTicket: (
    ticketId: string,
    payload: { body: string; attachment?: SupportAttachmentPayload },
  ) =>
    clientHttpClient.request<{ id: string }>(
      `/support/tickets/${encodeURIComponent(ticketId)}/reply`,
      { method: 'POST', body: payload },
    ),

  // Profile, Password, Theme, 2FA & Client Portal Session Logout-All
  getMyProfile: () => clientHttpClient.request<ClientProfileRecord>('/users/me'),

  updateMyProfile: (payload: {
    fullName?: string;
    preferredLocale?: 'ar' | 'en';
    certificateDisplayMode?: 'FULL_NAME' | 'FIRST_NAME_INITIAL';
    preferredTheme?: 'DARK' | 'LIGHT';
  }) =>
    clientHttpClient.request<ClientProfileRecord>('/users/me', {
      method: 'PATCH',
      body: payload,
    }),

  updateMyTheme: (preferredTheme: 'DARK' | 'LIGHT') =>
    clientHttpClient.request<{ preferredTheme: 'DARK' | 'LIGHT' }>('/users/me/theme', {
      method: 'PATCH',
      body: { preferredTheme },
    }),

  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    clientHttpClient.request<{ changed: boolean; revokedOtherSessions: number }>(
      '/auth/change-password',
      {
        method: 'POST',
        body: payload,
      },
    ),

  setup2fa: () =>
    clientHttpClient.request<ClientMfaSetupResponse>('/auth/portals/clients/2fa/setup', {
      method: 'POST',
    }),

  enable2fa: (code: string) =>
    clientHttpClient.request<ClientMfaEnableResponse>('/auth/portals/clients/2fa/enable', {
      method: 'POST',
      body: { code },
    }),

  disable2fa: (payload: { currentPassword: string; code: string }) =>
    clientHttpClient.request<{ disabled: boolean }>('/auth/portals/clients/2fa/disable', {
      method: 'POST',
      body: payload,
    }),

  getPushPublicKey: () =>
    clientHttpClient.request<{ configured: boolean; publicKey: string | null }>(
      '/engagement/push/public-key',
    ),

  getPushStatus: () =>
    clientHttpClient.request<{ configured: boolean; activeDevicesCount: number }>(
      '/engagement/push/status',
    ),

  subscribePush: (payload: { endpoint: string; keys: { p256dh: string; auth: string } }) =>
    clientHttpClient.request<{ subscribed: boolean }>('/engagement/push/subscribe', {
      method: 'POST',
      body: payload,
    }),

  unsubscribePush: (endpoint: string) =>
    clientHttpClient.request<{ unsubscribed: boolean }>('/engagement/push/unsubscribe', {
      method: 'POST',
      body: { endpoint },
    }),

  logoutAllClientSessions: () =>
    clientHttpClient.request<{ loggedOutAll: boolean; portalType: 'CLIENTS' }>(
      '/auth/portals/clients/logout-all',
      { method: 'POST' },
    ),
};

export type { PlaybackSessionResponse };
