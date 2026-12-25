import type { AccountTierCode } from '@/lib/api/types';
import type {
  UserStatusCode,
  VideoAssetRecord,
  VideoEncryptionCode,
} from '@/lib/api/dashboard-types';

export type ReviewStatusCode = 'PENDING' | 'APPROVED' | 'HIDDEN';
export type InstructorPortalRoleCode = 'INSTRUCTOR' | 'SUPER_ADMIN' | 'ACADEMY_MANAGER';

export interface InstructorProfileRecord {
  id: string;
  userId: string;
  specialtyAr: string;
  specialtyEn: string;
  bioAr: string;
  bioEn: string;
  isVerified: boolean;
  isActive: boolean;
  createdAt: string;
  user: {
    id: string;
    fullName: string;
    email: string;
    academyId: string;
    status: UserStatusCode;
  };
}

export interface InstructorCourseRecord {
  id: string;
  instructorId: string;
  levelCode: string;
  requiredTierCode: AccountTierCode;
  platform: 'MT4' | 'MT5' | 'IX_APP' | 'IX_SOCIAL';
  assetCategory: 'FOREX' | 'INDICES' | 'COMMODITIES' | 'CRYPTO' | 'STOCKS';
  slug: string;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  isPublished: boolean;
  createdAt: string;
  modules?: Array<{
    id: string;
    titleAr: string;
    titleEn: string;
    orderIndex: number;
    lessons: Array<{
      id: string;
      titleAr: string;
      titleEn: string;
      orderIndex: number;
      durationMinutes: number;
      isPreview: boolean;
      videoAssetId?: string | null;
      videoAsset?: VideoAssetRecord | null;
      pdfAssetKey?: string | null;
      watermarkEnabled?: boolean;
    }>;
  }>;
}

export interface InstructorQuizQuestionRecord {
  id: string;
  quizId: string;
  type: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TRUE_FALSE' | 'ESSAY';
  questionAr: string;
  questionEn: string;
  optionsJson?: Array<{ id: string; textAr: string; textEn: string; isCorrect: boolean }>;
  maxScore: number;
  orderIndex: number;
}

export interface InstructorQuizDetailRecord {
  id: string;
  courseId: string;
  titleAr: string;
  titleEn: string;
  durationMinutes: number;
  passingScorePct: number;
  maxAttempts: number;
  shuffleQuestions: boolean;
  shuffleChoices: boolean;
  isPublished: boolean;
  questions: InstructorQuizQuestionRecord[];
}

export interface InstructorQuizAttemptReviewRecord {
  id: string;
  quizId: string;
  userId: string;
  scorePct: number | null;
  passed: boolean | null;
  status: 'PENDING_MANUAL_REVIEW' | 'GRADED' | 'FAILED';
  submittedAt: string;
  quiz?: { id: string; titleAr: string; titleEn: string };
  student?: { id: string; fullName: string; academyId: string; email?: string };
  essayResponses: Array<{
    questionId: string;
    questionText: string;
    answerText: string;
    scoreAwarded?: number | null;
    maxScore: number;
    instructorFeedback?: string | null;
  }>;
}

export interface InstructorLiveSessionRecord {
  id: string;
  instructorId: string;
  titleAr: string;
  titleEn: string;
  descriptionAr?: string;
  descriptionEn?: string;
  startAt: string;
  durationMinutes: number;
  maxSeats: number;
  requiredTierCode: AccountTierCode;
  status: 'SCHEDULED' | 'LIVE' | 'ENDED' | 'CANCELLED';
  videoAssetId?: string | null;
  videoAsset?: {
    id: string;
    providerVideoId: string;
    encryptionMode: VideoEncryptionCode;
    status: string;
  } | null;
  confirmedBookingsCount: number;
  waitlistCount: number;
  bookings?: Array<{
    id: string;
    userId: string;
    status: 'CONFIRMED' | 'WAITLISTED' | 'CANCELLED';
    joinedAt?: string | null;
    attendanceStatus: 'PRESENT' | 'ABSENT' | 'LATE';
    student: { id: string; fullName: string; academyId: string };
  }>;
}

export interface StudentQuestionRecord {
  id: string;
  courseId: string;
  lessonId?: string | null;
  studentId: string;
  questionText: string;
  answerText?: string | null;
  status: 'PENDING' | 'REPLIED' | 'RESOLVED';
  createdAt: string;
  answeredAt?: string | null;
  course?: { id: string; titleAr: string; titleEn: string };
  lesson?: { id: string; titleAr: string; titleEn: string } | null;
  student?: { id: string; fullName: string; academyId: string };
}

export interface InstructorReviewRecord {
  id: string;
  rating: number;
  comment?: string | null;
  status: ReviewStatusCode;
  createdAt: string;
  course?: { id: string; titleAr: string; titleEn: string };
  liveSession?: { id: string; titleAr: string; titleEn: string };
  student?: { id: string; fullName: string; academyId: string };
}

export interface InstructorStudentRecord {
  userId: string;
  fullName: string;
  academyId: string;
  email?: string;
  enrolledCoursesCount: number;
  completedCoursesCount: number;
  averageQuizScorePct: number;
  hasCertificate: boolean;
  lastActiveAt: string;
}

export interface InstructorSupportTicketRecord {
  id: string;
  ticketNumber: string;
  subject: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  status: 'OPEN' | 'IN_PROGRESS' | 'WAITING_USER' | 'RESOLVED' | 'CLOSED';
  category: string;
  createdAt: string;
  messages: Array<{
    id: string;
    senderId: string;
    senderName: string;
    isStaff: boolean;
    message: string;
    createdAt: string;
    attachmentUrl?: string | null;
    attachmentFileName?: string | null;
  }>;
}

export interface InstructorContractSummaryRecord {
  id: string;
  contractTitle: string;
  revenueSharePct: number;
  fixedRetainerUsd: number;
  termsNotes?: string | null;
  effectiveFrom: string;
  effectiveTo?: string | null;
  isActive: boolean;
}
