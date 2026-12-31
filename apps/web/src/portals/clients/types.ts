import type {
  AccountTierCode,
  ActiveVideoSessionItem,
  AuthSessionResponse,
  BookListItem,
  BookSignedAccessResponse,
  CourseDetail,
  CourseLevel,
  CourseListItem,
  FxboAccountOpeningResponse,
  FxboSsoInitiateResponse,
  LessonNoteItem,
  LiveSessionItem,
  PaginatedResponse,
  PlaybackSessionResponse,
  QuizQuestionOption,
} from '@/lib/api/types';

export type ClientTradingPlatform = 'MT4' | 'MT5' | 'IX_APP' | 'IX_SOCIAL';
export type ClientTradingAccountSubtype = 'DEMO' | 'STP' | 'ECN' | 'PAMM' | 'SWAP_FREE';

export interface ClientCourseListItem extends CourseListItem {
  targetPlatforms?: ClientTradingPlatform[];
  progressPercent?: number;
  isEnrolled?: boolean;
  instructor: CourseListItem['instructor'] & {
    certificatesIssuedCount?: number;
    certifiedStudentsCount?: number;
  };
  ratingSummary?: {
    averageRating: number | null;
    reviewsCount: number;
  };
}

export interface ClientCourseDetail extends CourseDetail {
  targetPlatforms?: ClientTradingPlatform[];
  instructor: CourseDetail['instructor'] & {
    certificatesIssuedCount?: number;
    certifiedStudentsCount?: number;
  };
  ratingSummary?: {
    averageRating: number | null;
    reviewsCount: number;
  };
}

export interface ClientCourseLevel extends CourseLevel {
  trackNameAr?: string;
  trackNameEn?: string;
}

export interface ClientLessonNoteWithContext extends LessonNoteItem {
  lessonTitle?: string;
  courseTitle?: string;
  courseSlug?: string;
}

export interface ClientStudentQuestionRecord {
  id: string;
  courseId: string;
  lessonId?: string | null;
  questionText: string;
  answerText?: string | null;
  status: 'PENDING' | 'ANSWERED' | 'REPLIED' | 'RESOLVED';
  createdAt: string;
  answeredAt?: string | null;
  course?: { id: string; slug?: string; titleAr: string; titleEn: string };
  lesson?: { id: string; titleAr: string; titleEn: string } | null;
}

export interface ClientQuizQuestion {
  id: string;
  questionType: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TRUE_FALSE' | 'ESSAY';
  promptAr: string;
  promptEn: string;
  points: number;
  options: QuizQuestionOption[];
}

export interface ClientQuizStartResponse {
  attemptId: string;
  attemptNumber: number;
  startedAt: string;
  deadlineAt: string;
  durationMinutes: number;
  passScorePercent: number;
  remainingAttempts?: number | null;
  questions: ClientQuizQuestion[];
}

export interface ClientQuizSubmitResponse {
  attemptId: string;
  status: 'SUBMITTED' | 'PENDING_MANUAL_REVIEW' | 'GRADED' | 'TIMED_OUT';
  awaitingManualReview?: boolean;
  earnedPoints: number;
  totalPoints: number;
  scorePercent: number | null;
  passed: boolean | null;
  submittedAt: string;
  certificate: { id: string; serialCode: string } | null;
  explanations: Array<{
    questionId: string;
    explanationAr?: string | null;
    explanationEn?: string | null;
    instructorFeedback?: string | null;
  }>;
}

export interface ClientCertificateRecord {
  id: string;
  serialCode: string;
  status?: 'VALID' | 'REVOKED';
  issuedAt: string;
  revokedAt?: string | null;
  revokeReason?: string | null;
  instructorId?: string | null;
  instructorName?: string | null;
  course?: {
    id: string;
    slug?: string;
    titleAr: string;
    titleEn: string;
    instructor?: {
      id: string;
      specialtyAr?: string;
      specialtyEn?: string;
      user?: { fullName: string };
    } | null;
  };
  courseTitleAr?: string;
  courseTitleEn?: string;
}

export interface ClientCourseReviewState {
  eligible: boolean;
  review: {
    id: string;
    courseId: string;
    rating: number;
    comment: string | null;
    status: 'PENDING' | 'APPROVED' | 'HIDDEN';
    createdAt: string;
    updatedAt: string;
  } | null;
}

export interface ClientAchievementCourseItem {
  courseId: string;
  slug: string;
  titleAr: string;
  titleEn: string;
  instructorId: string | null;
  instructorName: string | null;
  progressPercent: number;
  completedLessonsCount: number;
  totalLessonsCount: number;
  lastAccessedAt: string | null;
  completedAt: string | null;
  quizAveragePercent: number | null;
  certificateId: string | null;
  certificateSerialCode: string | null;
  canReview: boolean;
  myReview: {
    id: string;
    rating: number;
    comment: string | null;
    status: 'PENDING' | 'APPROVED' | 'HIDDEN';
    updatedAt: string;
  } | null;
}

export interface ClientAchievementsResponse {
  stats: {
    completedCoursesCount: number;
    inProgressCoursesCount: number;
    certificatesCount: number;
    watchedLessonsCount: number;
    averageQuizScorePercent: number | null;
  };
  byInstructor: Array<{
    instructorId: string;
    instructorName: string;
    specialtyAr: string;
    specialtyEn: string;
    certificatesCount: number;
    courseTitlesAr: string[];
    courseTitlesEn: string[];
  }>;
  completedCourses: ClientAchievementCourseItem[];
  inProgressCourses: ClientAchievementCourseItem[];
  certificates: ClientCertificateRecord[];
}

export interface ClientCertificateDownloadResponse {
  certificateId?: string;
  serialCode?: string;
  signedUrl: string;
  expiresAt?: string;
}

export interface ClientLiveSessionJoinTokenResponse {
  sessionId: string;
  joinUrl?: string;
  joinToken: string;
  expiresAt?: string;
  role?: 'HOST' | 'ATTENDEE';
}

export interface ClientAnnouncementRecord {
  id: string;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  severity?: 'INFO' | 'WARNING' | 'IMPORTANT';
  targetPortal?: string;
  publishedAt?: string;
  createdAt: string;
  expiresAt?: string | null;
}

export interface ClientLoyaltySettings {
  isEnabled: boolean;
  contestsEnabled: boolean;
  pointsPerLesson: number;
  pointsPerQuizPass: number;
  pointsPerCourseComplete: number;
  activeContestTitleAr?: string | null;
  activeContestTitleEn?: string | null;
}

export interface ClientLoyaltyLedgerEntry {
  id: string;
  eventType: string;
  pointsDelta: number;
  balanceAfter: number;
  badgeCode?: string | null;
  referenceType?: string | null;
  referenceId?: string | null;
  note?: string | null;
  createdAt: string;
}

export interface ClientLoyaltyOverview {
  settings: ClientLoyaltySettings;
  pointsBalance: number;
  badges: Array<{
    badgeCode: string;
    awardedAtIso: string;
  }>;
  ledger: PaginatedResponse<ClientLoyaltyLedgerEntry>;
}

export interface ClientKycStatusResponse {
  status: 'NOT_STARTED' | 'UNSUBMITTED' | 'PENDING' | 'VERIFIED' | 'REJECTED' | 'EXPIRED' | 'RESUBMISSION_REQUIRED';
  providerName?: string | null;
  externalKycRef?: string | null;
  fxboSyncedAt?: string | null;
  verifiedAt?: string | null;
  expiresAt?: string | null;
  requireVerifiedForAdvanced?: boolean;
  sanitizedRejectReason?: string | null;
}

export interface ClientFxboStatusResponse {
  adapterMode?: string;
  fxboAvailable?: boolean;
  restApiAvailable?: boolean;
  clientApiAvailable?: boolean;
  tier?: {
    code: AccountTierCode;
    nameAr: string;
    nameEn: string;
    entitlement?: {
      maxCourseLevelOrder?: number;
      maxConcurrentVideoDevices?: number;
      allowLibraryDownload?: boolean;
      allowExclusiveCourses?: boolean;
    } | null;
  };
  tierSource?: string;
  kyc?: {
    status: string;
    providerName?: string | null;
    fxboSyncedAt?: string | null;
    verifiedAt?: string | null;
    sanitizedRejectReason?: string | null;
  } | null;
  link?: {
    fxboClientId: string | null;
    accountType: string;
    tradingAccountType?: ClientTradingAccountSubtype | null;
    accountStatus: string;
    kycSyncStatus?: string | null;
    lastSyncedAt?: string | null;
    lastSyncErrorCode?: string | null;
  } | null;
}

export interface ClientFxboUpgradeResponse {
  requestId?: string;
  status?: string;
  targetTradingAccountType?: ClientTradingAccountSubtype;
  redirectUrl?: string | null;
  message?: string;
  degraded?: boolean;
}

export interface ClientFxboSsoCallbackResponse extends Partial<AuthSessionResponse> {
  returnTo?: string;
  tierUpdated?: boolean;
  fxboClientId?: string;
  accountType?: string;
  tradingAccountType?: ClientTradingAccountSubtype;
  accountStatus?: string;
  kycStatus?: string;
  portalType?: 'CLIENTS';
}

export interface ClientRegisterPayload {
  fullName: string;
  email: string;
  password: string;
  preferredLocale: 'ar' | 'en';
  certificateDisplayMode?: 'FULL_NAME' | 'FIRST_NAME_INITIAL';
}

export type TradingToolCurrency = 'USD' | 'EUR' | 'GBP' | 'AED' | 'SAR';
export type TradingToolTypeCode = 'PIP_VALUE' | 'MARGIN_CALCULATOR' | 'SPREAD_COST';

export interface TradingCalculationResult<TOutputs extends Record<string, number | string>> {
  toolType: TradingToolTypeCode;
  saved: boolean;
  savedLogId: string | null;
  outputs: TOutputs;
}

export interface TradingCalculationLogItem {
  id: string;
  toolType: TradingToolTypeCode;
  symbol: string;
  inputsJson: Record<string, unknown>;
  outputsJson: Record<string, unknown>;
  note?: string | null;
  createdAt: string;
}

export interface MarketInsightsSnapshot {
  mode: 'sandbox_curated' | 'external_feed';
  generatedAtIso: string;
  disclaimerAr: string;
  disclaimerEn: string;
  sessions: Array<{
    sessionCode: 'SYDNEY' | 'TOKYO' | 'LONDON' | 'NEW_YORK';
    labelAr: string;
    labelEn: string;
    openUtc: string;
    closeUtc: string;
    status: 'OPEN' | 'CLOSED';
  }>;
  economicCalendar: Array<{
    id: string;
    titleAr: string;
    titleEn: string;
    currency: string;
    impact: 'HIGH' | 'MEDIUM' | 'LOW';
    scheduledTimeUtc: string;
    forecast: string;
    previous: string;
  }>;
  watchlistHighlights: Array<{
    symbol: string;
    category: 'FX' | 'METALS' | 'INDICES' | 'COMMODITIES';
    typicalPipSize: number;
    educationalFocusAr: string;
    educationalFocusEn: string;
  }>;
}

export type ReviewModerationStatus = 'PENDING' | 'APPROVED' | 'HIDDEN';

export interface ClientCourseReviewRecord {
  id: string;
  courseId: string;
  rating: number;
  comment?: string | null;
  status: ReviewModerationStatus;
  createdAt: string;
  student?: { id: string; fullName: string; shortName?: string | null };
}

export interface ClientPublicReviewsResponse<T> {
  averageRating: number | null;
  items: T[];
  meta: PaginatedResponse<T>['meta'];
}

export type SupportTicketPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type SupportTicketStatus = 'OPEN' | 'IN_PROGRESS' | 'WAITING_USER' | 'RESOLVED' | 'CLOSED';
export type AllowedSupportMime = 'application/pdf' | 'image/png' | 'image/jpeg' | 'image/webp';

export interface SupportAttachmentPayload {
  filename: string;
  mimeType: AllowedSupportMime;
  base64: string;
}

export interface ClientSupportMessageRecord {
  id: string;
  ticketId: string;
  senderId: string;
  senderRoleCode: string;
  body: string;
  attachmentStorageKey?: string | null;
  isInternalNote: boolean;
  createdAt: string;
  sender?: {
    id: string;
    fullName: string;
    shortName?: string | null;
    academyId?: string;
  };
}

export interface ClientSupportTicketRecord {
  id: string;
  ticketNumber: string;
  portalType: 'CLIENTS' | 'INSTRUCTORS' | 'ADMINISTRATION';
  category: string;
  priority: SupportTicketPriority;
  status: SupportTicketStatus;
  subject: string;
  externalServiceDeskRef?: string | null;
  createdAt: string;
  updatedAt: string;
  _count?: { messages: number };
  messages?: ClientSupportMessageRecord[];
}

export interface ClientProfileRecord {
  id: string;
  academyId: string;
  email: string;
  fullName: string;
  shortName?: string | null;
  preferredLocale: 'ar' | 'en';
  preferredTheme?: 'DARK' | 'LIGHT';
  certificateDisplayMode: 'FULL_NAME' | 'FIRST_NAME_INITIAL';
  mfaEnabled: boolean;
  emailVerified: boolean;
  roleCode?: string;
  accountTierCode?: AccountTierCode;
}

export interface ClientMfaSetupResponse {
  secretMasked?: string;
  manualKey?: string;
  otpauthUrl: string;
}

export interface ClientMfaEnableResponse {
  enabled: boolean;
  recoveryCodes: string[];
}

export type {
  AccountTierCode,
  ActiveVideoSessionItem,
  BookListItem,
  BookSignedAccessResponse,
  CourseDetail,
  CourseLevel,
  CourseListItem,
  FxboAccountOpeningResponse,
  FxboSsoInitiateResponse,
  LessonNoteItem,
  LiveSessionItem,
  PaginatedResponse,
  PlaybackSessionResponse,
};
