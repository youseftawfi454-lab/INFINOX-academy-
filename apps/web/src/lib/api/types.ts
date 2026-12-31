export type AccountTierCode = 'ACADEMY_FREE' | 'DEMO_TRADER' | 'LIVE_CLIENT' | 'VIP_CLIENT';

export type UserRoleCode =
  | 'SUPER_ADMIN'
  | 'ACADEMY_MANAGER'
  | 'CONTENT_EDITOR'
  | 'INSTRUCTOR'
  | 'SUPPORT_AGENT'
  | 'STUDENT';

/**
 * Temporary toggle pausing mandatory 2FA setup screens and redirects across
 * portals and legacy routes while preserving optional 2FA verification & setup.
 * Flip back to `true` to re-enable mandatory 2FA enforcement.
 */
export const ENFORCE_MANDATORY_MFA: boolean = false;

export interface AcademyStats {
  foundedYear: number;
  instrumentsCount: number;
  coursesCount: number;
  studentsCount: number;
  instructorsCount: number;
}

export interface RegulatoryLicenseItem {
  id: string;
  jurisdictionAr: string;
  jurisdictionEn: string;
  entityName: string;
  regulatorLabelAr: string;
  regulatorLabelEn: string;
  licenseCode: string;
  address: string;
  isPrimaryTimeline: boolean;
}

export interface FeaturedCourseItem {
  id: string;
  slug: string;
  levelCode: '01' | '02' | '03' | '04';
  titleAr: string;
  titleEn: string;
  summaryAr: string;
  summaryEn: string;
  lessonsCount: number;
  durationHours: number;
  requiredTierLabelAr: string;
  requiredTierLabelEn: string;
}

export interface FeaturedBookItem {
  id: string;
  slug: string;
  titleAr: string;
  titleEn: string;
  authorName: string;
  pageCount: number;
  categoryAr: string;
  categoryEn: string;
}

export interface UpcomingLiveSessionItem {
  id: string;
  titleAr: string;
  titleEn: string;
  instructorName: string;
  startAtIso: string;
  capacity: number;
  bookedCount: number;
}

export interface HomepagePayload {
  source: 'live-api' | 'preview-fallback';
  stats: AcademyStats;
  licenses: RegulatoryLicenseItem[];
  courses: FeaturedCourseItem[];
  books: FeaturedBookItem[];
  liveSessions: UpcomingLiveSessionItem[];
}

export interface PaginatedMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedResponse<T> {
  items: T[];
  meta: PaginatedMeta;
}

export interface AuthUserProfile {
  id: string;
  academyId: string;
  email: string;
  fullName: string;
  shortName?: string | null;
  preferredLocale: 'ar' | 'en';
  roleCode: UserRoleCode;
  accountTierCode: AccountTierCode;
  tierRank: number;
  mfaEnabled: boolean;
  emailVerified: boolean;
  certificateDisplayMode?: 'FULL_NAME' | 'FIRST_NAME_INITIAL';
  permissions?: string[];
}

export interface AuthSessionResponse {
  clientMode: 'web' | 'mobile';
  user: AuthUserProfile;
  recommendMfa: boolean;
  requireMfa: boolean;
  mfaSetupRequired: boolean;
  verificationRequired?: boolean;
  devEmailVerificationToken?: string;
}

export interface LoginResponse extends Partial<AuthSessionResponse> {
  mfaRequired: boolean;
  mfaChallengeToken?: string;
}

export interface MfaSetupResponse {
  secret: string;
  otpauthUrl: string;
  qrCodeDataUrl?: string;
}

export interface MfaEnableResponse extends AuthSessionResponse {
  enabled: boolean;
  recoveryCodes: string[];
}

export interface CourseLevel {
  id: string;
  code: '01' | '02' | '03' | '04';
  titleAr: string;
  titleEn: string;
  descriptionAr?: string | null;
  descriptionEn?: string | null;
  sortOrder: number;
}

export interface CourseListItem {
  id: string;
  slug: string;
  titleAr: string;
  titleEn: string;
  summaryAr: string;
  summaryEn: string;
  requiredTier: AccountTierCode;
  isExclusive: boolean;
  thumbnailKey?: string | null;
  estimatedMinutes?: number | null;
  level: {
    code: '01' | '02' | '03' | '04';
    titleAr: string;
    titleEn: string;
    sortOrder: number;
  };
  instructor: {
    id: string;
    specialtyAr?: string | null;
    specialtyEn?: string | null;
    user: { fullName: string; shortName?: string | null };
  };
  _count?: { modules: number; enrollments: number };
}

export type LessonType = 'ENCRYPTED_VIDEO' | 'ARTICLE' | 'PDF_GUIDE' | 'QUIZ' | 'LIVE_REPLAY';

export interface CourseLessonItem {
  id: string;
  sortOrder: number;
  titleAr: string;
  titleEn: string;
  lessonType: LessonType;
  durationSeconds?: number | null;
  isPreview: boolean;
  hasProtectedVideo: boolean;
  contentAr?: string | null;
  contentEn?: string | null;
  completed?: boolean;
}

export interface CourseModuleItem {
  id: string;
  sortOrder: number;
  titleAr: string;
  titleEn: string;
  descriptionAr?: string | null;
  descriptionEn?: string | null;
  lessons: CourseLessonItem[];
}

export interface CourseDetail {
  id: string;
  slug: string;
  titleAr: string;
  titleEn: string;
  summaryAr: string;
  summaryEn: string;
  descriptionAr: string;
  descriptionEn: string;
  requiredTier: AccountTierCode;
  isExclusive: boolean;
  estimatedMinutes?: number | null;
  thumbnailKey?: string | null;
  isEnrolled: boolean;
  progressPercent?: number;
  level: CourseLevel;
  prerequisiteCourse?: { id: string; slug: string; titleAr: string; titleEn: string } | null;
  instructor: {
    id: string;
    bioAr?: string | null;
    bioEn?: string | null;
    specialtyAr?: string | null;
    specialtyEn?: string | null;
    user: { fullName: string; shortName?: string | null };
  };
  modules: CourseModuleItem[];
  quizzes?: Array<{ id: string; titleAr: string; titleEn: string; durationMinutes: number; passScorePercent: number }>;
}

export interface LessonNoteItem {
  id: string;
  lessonId: string;
  timestampSeconds: number;
  body: string;
  createdAt: string;
  updatedAt?: string;
}

export interface PlaybackWatermarkPayload {
  enabled: boolean;
  fullName: string;
  academyId8: string;
  maskedEmail: string;
  serverTimestamp: string;
  displayText: string;
  opacity: number;
  fontSize: number;
  moveIntervalSeconds: number;
  rotationDegrees: number;
}

export interface PlaybackSessionResponse {
  sessionId: string;
  sessionToken: string;
  expiresAt: string;
  playback: {
    provider: string;
    encryptionMode: string;
    manifestType: 'HLS' | 'DASH';
    manifestUrl: string;
    licenseToken?: string | null;
    maskKey?: string | null;
    allowedQualities: string[];
    durationSeconds: number;
  };
  watermark: PlaybackWatermarkPayload;
}

export interface ActiveVideoSessionItem {
  id: string;
  platform: string;
  lastHeartbeatAt: string;
  expiresAt: string;
  createdAt: string;
  videoAsset?: { title: string };
}

export interface BookListItem {
  id: string;
  slug: string;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  authorName: string;
  category: string;
  pageCount?: number | null;
  watermarkEnabled: boolean;
  requiredTier: AccountTierCode;
  isPreview: boolean;
  level?: { code: string; titleAr: string; titleEn: string } | null;
}

export interface BookSignedAccessResponse {
  bookId: string;
  titleAr: string;
  titleEn: string;
  signedUrl: string;
  expiresAt: string;
  watermark: {
    enabled: boolean;
    text?: string;
    jobId?: string | null;
    status?: 'READY' | 'PROCESSING' | 'PENDING';
  };
}

export interface QuizQuestionOption {
  id: string;
  sortOrder: number;
  labelAr: string;
  labelEn: string;
}

export interface QuizQuestion {
  id: string;
  questionType: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TRUE_FALSE';
  promptAr: string;
  promptEn: string;
  points: number;
  options: QuizQuestionOption[];
}

export interface QuizStartResponse {
  attemptId: string;
  attemptNumber: number;
  startedAt: string;
  deadlineAt: string;
  durationMinutes: number;
  passScorePercent: number;
  remainingAttempts?: number | null;
  questions: QuizQuestion[];
}

export interface QuizSubmitResponse {
  attemptId: string;
  status: string;
  earnedPoints: number;
  totalPoints: number;
  scorePercent: number;
  passed: boolean;
  submittedAt: string;
  remainingAttempts?: number | null;
  certificate: { id: string; serialCode: string } | null;
  explanations: Array<{
    questionId: string;
    explanationAr?: string | null;
    explanationEn?: string | null;
  }>;
}

export interface CertificateVerifyResponse {
  valid?: boolean;
  serialCode: string;
  verificationCode?: string;
  status: 'VALID' | 'REVOKED';
  holderName: string;
  recipientDisplayName?: string;
  displayMode: 'FULL_NAME' | 'FIRST_NAME_INITIAL';
  courseTitleAr: string;
  courseTitleEn: string;
  instructorName?: string | null;
  issuedAt: string;
  revokedAt: string | null;
  revokeReason?: string | null;
  qrVerifyUrl: string;
  qrCodeDataUrl?: string;
}

export type LiveSessionStatus = 'SCHEDULED' | 'LIVE' | 'ENDED' | 'CANCELLED';

export interface LiveSessionItem {
  id: string;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  startAt: string;
  endAt: string;
  timezone: string;
  capacity: number;
  bookedCount: number;
  requiredTier: AccountTierCode;
  status: LiveSessionStatus;
  recordingVideoAssetId?: string | null;
  recordingLessonId?: string | null;
  myBookingStatus?: 'CONFIRMED' | 'WAITLISTED' | 'CANCELLED' | null;
  instructor: {
    id: string;
    specialtyAr?: string | null;
    specialtyEn?: string | null;
    user: { fullName: string; shortName?: string | null };
  };
}

export interface FxboAccountOpeningResponse {
  redirectUrl?: string;
  referenceId?: string;
  status: string;
  mode?: string;
}

export interface FxboSsoInitiateResponse {
  authorizationUrl: string;
  state: string;
  nonce?: string;
}

export interface FxboStatusResponse {
  linked: boolean;
  fxboClientId?: string | null;
  accountTierCode: AccountTierCode;
  kycStatus?: string | null;
  lastSyncedAt?: string | null;
}

export interface ProblemFieldError {
  field: string;
  code: string;
  message: string;
}

export interface ProblemDetailsPayload {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  code?: string;
  requestId?: string;
  timestamp?: string;
  invalidParams?: Array<{ name: string; reason: string }>;
  fieldErrors?: ProblemFieldError[];
}
