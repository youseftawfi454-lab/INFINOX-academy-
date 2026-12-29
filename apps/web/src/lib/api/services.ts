import { apiRequest, assertNoRawVideoUrl } from './http-client';
import type {
  AccountTierCode,
  ActiveVideoSessionItem,
  AuthSessionResponse,
  AuthUserProfile,
  BookListItem,
  BookSignedAccessResponse,
  CertificateVerifyResponse,
  CourseDetail,
  CourseLevel,
  CourseListItem,
  FxboAccountOpeningResponse,
  FxboSsoInitiateResponse,
  FxboStatusResponse,
  LessonNoteItem,
  LiveSessionItem,
  LoginResponse,
  MfaEnableResponse,
  MfaSetupResponse,
  PaginatedResponse,
  PlaybackSessionResponse,
  QuizStartResponse,
  QuizSubmitResponse,
} from './types';

function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      search.set(key, String(value).trim());
    }
  });
  const encoded = search.toString();
  return encoded ? `?${encoded}` : '';
}

export const authApi = {
  me: () => apiRequest<AuthUserProfile>('/auth/me'),

  login: (payload: { email: string; password: string; deviceLabel?: string }) =>
    apiRequest<LoginResponse>('/auth/login', {
      method: 'POST',
      body: { ...payload, clientMode: 'web' },
      skipAuthRefresh: true,
    }),

  register: (payload: {
    email: string;
    password: string;
    fullName: string;
    preferredLocale: 'ar' | 'en';
  }) =>
    apiRequest<AuthSessionResponse>('/auth/register', {
      method: 'POST',
      body: { ...payload, clientMode: 'web' },
      skipAuthRefresh: true,
    }),

  logout: () => apiRequest<{ loggedOut: boolean }>('/auth/logout', { method: 'POST', skipAuthRefresh: true }),

  logoutAll: () => apiRequest<{ loggedOutAll: boolean }>('/auth/logout-all', { method: 'POST' }),

  verifyEmail: (token: string) =>
    apiRequest<{ verified: boolean }>('/auth/verify-email', {
      method: 'POST',
      body: { token },
      skipAuthRefresh: true,
    }),

  resendVerification: (email: string) =>
    apiRequest<{ message?: string }>('/auth/resend-verification', {
      method: 'POST',
      body: { email },
      skipAuthRefresh: true,
    }),

  forgotPassword: (email: string) =>
    apiRequest<{ message?: string }>('/auth/forgot-password', {
      method: 'POST',
      body: { email },
      skipAuthRefresh: true,
    }),

  resetPassword: (token: string, newPassword: string) =>
    apiRequest<{ reset: boolean }>('/auth/reset-password', {
      method: 'POST',
      body: { token, newPassword },
      skipAuthRefresh: true,
    }),

  setupMfa: () => apiRequest<MfaSetupResponse>('/auth/2fa/setup', { method: 'POST' }),

  enableMfa: (code: string) =>
    apiRequest<MfaEnableResponse>('/auth/2fa/enable', {
      method: 'POST',
      body: { code },
    }),

  verifyMfaLogin: (payload: { mfaChallengeToken: string; code: string; deviceLabel?: string }) =>
    apiRequest<AuthSessionResponse>('/auth/2fa/verify', {
      method: 'POST',
      body: { ...payload, clientMode: 'web' },
      skipAuthRefresh: true,
    }),

  disableMfa: (payload: { currentPassword: string; code: string }) =>
    apiRequest<{ disabled: boolean }>('/auth/2fa/disable', {
      method: 'POST',
      body: payload,
    }),
};

export const fxboApi = {
  initiateSso: (payload: { locale: 'ar' | 'en'; returnTo?: string }) =>
    apiRequest<FxboSsoInitiateResponse>('/fxbo/sso/initiate', {
      method: 'POST',
      body: payload,
      skipAuthRefresh: true,
    }),

  completeSso: (payload: { code: string; state: string; nonce: string }) =>
    apiRequest<AuthSessionResponse & { linked?: boolean }>('/fxbo/sso/callback', {
      method: 'POST',
      body: payload,
      skipAuthRefresh: true,
    }),

  openTradingAccount: (payload: {
    accountType: 'DEMO' | 'LIVE';
    preferredPlatform?: 'MT4' | 'MT5' | 'WEB';
    locale?: 'ar' | 'en';
  }) =>
    apiRequest<FxboAccountOpeningResponse>('/fxbo/account-opening', {
      method: 'POST',
      body: payload,
    }),

  myStatus: () => apiRequest<FxboStatusResponse>('/fxbo/me/status'),
};

export const coursesApi = {
  listLevels: () => apiRequest<CourseLevel[]>('/courses/levels'),

  list: (query: {
    page?: number;
    limit?: number;
    search?: string;
    levelCode?: string;
    requiredTier?: AccountTierCode | '';
  }) =>
    apiRequest<PaginatedResponse<CourseListItem>>(
      `/courses${buildQuery({
        page: query.page ?? 1,
        limit: query.limit ?? 9,
        search: query.search,
        levelCode: query.levelCode,
        requiredTier: query.requiredTier || undefined,
      })}`,
    ),

  detail: (slug: string) => apiRequest<CourseDetail>(`/courses/${encodeURIComponent(slug)}`),

  enroll: (courseId: string) =>
    apiRequest<{ enrolled: boolean; enrollmentId?: string }>(`/courses/${encodeURIComponent(courseId)}/enroll`, {
      method: 'POST',
    }),

  updateProgress: (
    lessonId: string,
    payload: { watchedSeconds: number; lastPositionSeconds: number; completionPercent: number },
  ) =>
    apiRequest<{ courseProgressPercent?: number; completed?: boolean }>(
      `/courses/lessons/${encodeURIComponent(lessonId)}/progress`,
      {
        method: 'POST',
        body: payload,
      },
    ),

  listNotes: (lessonId: string) =>
    apiRequest<LessonNoteItem[]>(`/courses/lessons/${encodeURIComponent(lessonId)}/notes`),

  createNote: (lessonId: string, payload: { timestampSeconds?: number; body: string }) =>
    apiRequest<LessonNoteItem>(`/courses/lessons/${encodeURIComponent(lessonId)}/notes`, {
      method: 'POST',
      body: payload,
    }),

  deleteNote: (noteId: string) =>
    apiRequest<{ deleted: boolean }>(`/courses/notes/${encodeURIComponent(noteId)}`, {
      method: 'DELETE',
    }),
};

export const videoApi = {
  createPlaybackSession: async (lessonId: string, deviceFingerprint: string) => {
    const data = await apiRequest<PlaybackSessionResponse>(
      `/lessons/${encodeURIComponent(lessonId)}/playback-session`,
      {
        method: 'POST',
        body: { deviceFingerprint, platform: 'WEB' },
      },
    );
    assertNoRawVideoUrl(data.playback.manifestUrl);
    return data;
  },

  heartbeat: (sessionId: string, payload: { sessionToken: string; deviceFingerprint: string }) =>
    apiRequest<{
      sessionId?: string;
      status?: string;
      active?: boolean;
      expiresAt: string;
      serverTimestamp?: string;
      licenseToken?: string | null;
      maskKey?: string | null;
    }>(`/video-sessions/${encodeURIComponent(sessionId)}/heartbeat`, {
      method: 'POST',
      body: payload,
    }),

  revokeSession: (sessionId: string, keepalive = false) =>
    apiRequest<{ revoked: boolean }>(`/video-sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
      keepalive,
    }),

  listActiveSessions: () => apiRequest<ActiveVideoSessionItem[]>('/video-sessions/active'),

  reportIncident: (payload: {
    incidentType:
      | 'WATERMARK_TAMPER_DETECTED'
      | 'KEY_SCRAPING_ANOMALY'
      | 'UNAUTHORIZED_ASSET_ACCESS'
      | 'IOS_SCREEN_CAPTURE_DETECTED'
      | 'DEVICE_LIMIT_EXCEEDED'
      | 'SIGNED_URL_CONTEXT_MISMATCH';
    accessSessionId?: string;
    clientNote?: string;
  }) =>
    apiRequest<{ recorded: boolean }>('/video-security/incidents', {
      method: 'POST',
      body: payload,
    }),
};

export const booksApi = {
  list: (query: {
    page?: number;
    limit?: number;
    search?: string;
    category?: string;
    requiredTier?: AccountTierCode | '';
  }) =>
    apiRequest<PaginatedResponse<BookListItem>>(
      `/books${buildQuery({
        page: query.page ?? 1,
        limit: query.limit ?? 12,
        search: query.search,
        category: query.category,
        requiredTier: query.requiredTier || undefined,
      })}`,
    ),

  getAccess: (bookId: string) =>
    apiRequest<BookSignedAccessResponse>(`/books/${encodeURIComponent(bookId)}/access`),
};

export const quizzesApi = {
  start: (quizId: string) =>
    apiRequest<QuizStartResponse>(`/quizzes/${encodeURIComponent(quizId)}/start`, {
      method: 'POST',
    }),

  submit: (
    attemptId: string,
    answers: Array<{ questionId: string; selectedOptionIds: string[] }>,
  ) =>
    apiRequest<QuizSubmitResponse>(`/quizzes/attempts/${encodeURIComponent(attemptId)}/submit`, {
      method: 'POST',
      body: { answers },
    }),
};

export const certificatesApi = {
  verifyPublic: (code: string) =>
    apiRequest<CertificateVerifyResponse>(
      `/certificates/verify/${encodeURIComponent(code.trim().toUpperCase())}`,
      { skipAuthRefresh: true },
    ),

  listMine: () => apiRequest<CertificateVerifyResponse[]>('/certificates/me'),

  getSignedDownload: (id: string) =>
    apiRequest<{ signedUrl: string; expiresAt: string }>(
      `/certificates/${encodeURIComponent(id)}/download`,
    ),
};

export const liveSessionsApi = {
  list: () => apiRequest<LiveSessionItem[]>('/live-sessions'),

  bookSeat: (sessionId: string) =>
    apiRequest<{ id: string; status: 'CONFIRMED' | 'WAITLISTED' }>(
      `/live-sessions/${encodeURIComponent(sessionId)}/book`,
      { method: 'POST' },
    ),

  cancelBooking: (sessionId: string) =>
    apiRequest<{ cancelled: boolean; promotedUserId?: string | null }>(
      `/live-sessions/${encodeURIComponent(sessionId)}/book`,
      { method: 'DELETE' },
    ),

  getJoinToken: (sessionId: string) =>
    apiRequest<{ joinUrl: string; token: string; expiresAt: string }>(
      `/live-sessions/${encodeURIComponent(sessionId)}/join-token`,
      { method: 'POST' },
    ),
};
