-- INFINOX Trading Academy — Initial PostgreSQL 16 Migration
-- Matches apps/api/prisma/schema.prisma exactly.
-- All identifiers strictly <= 63 characters for PostgreSQL compatibility.
-- Security invariants: ZERO raw/MP4 video URLs, ZERO trading passwords, ZERO KYC documents.

-- ============================================================================
-- EXTENSIONS
-- ============================================================================
-- CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- ENUMS
-- ============================================================================
CREATE TYPE "UserStatus" AS ENUM ('PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'LOCKED');
CREATE TYPE "CertificateDisplayMode" AS ENUM ('FULL_NAME', 'FIRST_NAME_INITIAL');
CREATE TYPE "AccountTierCode" AS ENUM ('GUEST', 'ACADEMY_FREE', 'DEMO_TRADER', 'LIVE_CLIENT', 'VIP_CLIENT');
CREATE TYPE "TierSource" AS ENUM ('SYSTEM_DEFAULT', 'FXBO_SYNC', 'MANUAL_OVERRIDE');
CREATE TYPE "FxboAccountType" AS ENUM ('NONE', 'DEMO', 'LIVE', 'VIP');
CREATE TYPE "FxboAccountStatus" AS ENUM ('UNLINKED', 'PENDING', 'ACTIVE', 'RESTRICTED', 'SUSPENDED', 'CLOSED');
CREATE TYPE "PublishStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'PUBLISHED', 'ARCHIVED');
CREATE TYPE "LessonType" AS ENUM ('ENCRYPTED_VIDEO', 'ARTICLE', 'LIVE_REPLAY', 'QUIZ_LINK');
CREATE TYPE "VideoProvider" AS ENUM ('INTERNAL_SANDBOX', 'CLOUDFLARE_STREAM', 'BUNNY_STREAM', 'AWS_MEDIA_CONVERT', 'MUX');
CREATE TYPE "VideoAssetStatus" AS ENUM ('UPLOADING', 'QUEUED', 'TRANSCODING', 'ENCRYPTED', 'FAILED', 'ARCHIVED');
CREATE TYPE "VideoEncryptionMode" AS ENUM ('NONE_MOCK', 'HLS_AES_128', 'MULTI_DRM_READY');
CREATE TYPE "WatermarkScope" AS ENUM ('GLOBAL_DEFAULT', 'COURSE', 'LESSON');
CREATE TYPE "QuestionType" AS ENUM ('MCQ', 'MULTI_SELECT', 'TRUE_FALSE');
CREATE TYPE "QuizAttemptStatus" AS ENUM ('IN_PROGRESS', 'SUBMITTED', 'TIMED_OUT', 'CANCELLED');
CREATE TYPE "LiveProviderType" AS ENUM ('INTERNAL_SANDBOX', 'ZOOM', 'MS_TEAMS', 'LIVEKIT', 'AGORA');
CREATE TYPE "LiveSessionStatus" AS ENUM ('SCHEDULED', 'LIVE', 'ENDED', 'CANCELLED');
CREATE TYPE "BookingStatus" AS ENUM ('CONFIRMED', 'WAITLISTED', 'CANCELLED', 'ATTENDED');
CREATE TYPE "WebhookSource" AS ENUM ('FXBO');
CREATE TYPE "WebhookStatus" AS ENUM ('PENDING', 'PROCESSING', 'PROCESSED', 'RETRYING', 'DEAD_LETTER', 'REJECTED');
CREATE TYPE "NotificationType" AS ENUM ('SYSTEM', 'COURSE', 'QUIZ', 'CERTIFICATE', 'LIVE_SESSION', 'FXBO_SYNC', 'SECURITY_ALERT');
CREATE TYPE "SecurityIncidentType" AS ENUM (
  'DEVICE_LIMIT_EXCEEDED',
  'SIGNED_URL_CONTEXT_MISMATCH',
  'KEY_SCRAPING_ANOMALY',
  'IOS_SCREEN_CAPTURE_DETECTED',
  'WATERMARK_TAMPER_DETECTED',
  'UNAUTHORIZED_ASSET_ACCESS'
);
CREATE TYPE "SecuritySeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');
CREATE TYPE "IncidentStatus" AS ENUM ('OPEN', 'UNDER_REVIEW', 'DISMISSED', 'ACTION_TAKEN');

-- ============================================================================
-- 1. IDENTITY, RBAC, ACCOUNT TIERS & FXBO LINKAGE
-- ============================================================================

CREATE TABLE "roles" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" VARCHAR(64) NOT NULL,
  "name_ar" VARCHAR(120) NOT NULL,
  "name_en" VARCHAR(120) NOT NULL,
  "description_ar" TEXT NOT NULL,
  "description_en" TEXT NOT NULL,
  "require_mfa" BOOLEAN NOT NULL DEFAULT false,
  "recommend_mfa" BOOLEAN NOT NULL DEFAULT false,
  "is_system" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "permissions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" VARCHAR(96) NOT NULL,
  "resource" VARCHAR(48) NOT NULL,
  "action" VARCHAR(48) NOT NULL,
  "description_ar" TEXT NOT NULL,
  "description_en" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "role_permissions" (
  "role_id" UUID NOT NULL,
  "permission_id" UUID NOT NULL,
  "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role_id", "permission_id")
);

CREATE TABLE "account_tiers" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" "AccountTierCode" NOT NULL,
  "name_ar" VARCHAR(120) NOT NULL,
  "name_en" VARCHAR(120) NOT NULL,
  "description_ar" TEXT NOT NULL,
  "description_en" TEXT NOT NULL,
  "rank" INTEGER NOT NULL,
  "fxbo_auto_sync_enabled" BOOLEAN NOT NULL DEFAULT true,
  "grace_period_days" INTEGER NOT NULL DEFAULT 14,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "account_tiers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_account_tiers_rank_nonneg" CHECK ("rank" >= 0),
  CONSTRAINT "chk_account_tiers_grace_nonneg" CHECK ("grace_period_days" >= 0)
);

CREATE TABLE "tier_entitlements" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tier_id" UUID NOT NULL,
  "max_course_level_order" INTEGER NOT NULL DEFAULT 0,
  "allow_exclusive_courses" BOOLEAN NOT NULL DEFAULT false,
  "allow_all_books" BOOLEAN NOT NULL DEFAULT false,
  "allowed_book_categories" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "monthly_live_sessions_limit" INTEGER,
  "allow_private_vip_sessions" BOOLEAN NOT NULL DEFAULT false,
  "quiz_max_attempts" INTEGER,
  "quiz_cooldown_hours" INTEGER NOT NULL DEFAULT 24,
  "max_concurrent_video_devices" INTEGER NOT NULL DEFAULT 1,
  "max_registered_devices" INTEGER NOT NULL DEFAULT 2,
  "certificate_eligible" BOOLEAN NOT NULL DEFAULT false,
  "exclusive_certificates_eligible" BOOLEAN NOT NULL DEFAULT false,
  "updated_by_id" UUID,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tier_entitlements_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_tier_ent_level_nonneg" CHECK ("max_course_level_order" >= 0),
  CONSTRAINT "chk_tier_ent_live_limit" CHECK ("monthly_live_sessions_limit" IS NULL OR "monthly_live_sessions_limit" >= 0),
  CONSTRAINT "chk_tier_ent_quiz_max" CHECK ("quiz_max_attempts" IS NULL OR "quiz_max_attempts" > 0),
  CONSTRAINT "chk_tier_ent_cooldown_nonneg" CHECK ("quiz_cooldown_hours" >= 0),
  CONSTRAINT "chk_tier_ent_conc_dev_nonneg" CHECK ("max_concurrent_video_devices" >= 0),
  CONSTRAINT "chk_tier_ent_reg_ge_conc" CHECK ("max_registered_devices" >= "max_concurrent_video_devices")
);

CREATE TABLE "users" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "academy_id" VARCHAR(32) NOT NULL,
  "email" VARCHAR(254) NOT NULL,
  "password_hash" TEXT NOT NULL,
  "full_name" VARCHAR(160) NOT NULL,
  "short_name" VARCHAR(80) NOT NULL,
  "phone_masked" VARCHAR(32),
  "preferred_locale" VARCHAR(5) NOT NULL DEFAULT 'ar',
  "status" "UserStatus" NOT NULL DEFAULT 'PENDING_VERIFICATION',
  "role_id" UUID NOT NULL,
  "account_tier_id" UUID NOT NULL,
  "tier_source" "TierSource" NOT NULL DEFAULT 'SYSTEM_DEFAULT',
  "tier_override_expires_at" TIMESTAMP(3),
  "certificate_display_mode" "CertificateDisplayMode" NOT NULL DEFAULT 'FULL_NAME',
  "email_verified_at" TIMESTAMP(3),
  "mfa_enabled" BOOLEAN NOT NULL DEFAULT false,
  "mfa_secret_encrypted" TEXT,
  "mfa_recovery_codes_hash" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "failed_login_attempts" INTEGER NOT NULL DEFAULT 0,
  "locked_until" TIMESTAMP(3),
  "last_login_at" TIMESTAMP(3),
  "suspended_at" TIMESTAMP(3),
  "suspend_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "users_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_users_locale" CHECK ("preferred_locale" IN ('ar', 'en')),
  CONSTRAINT "chk_users_failed_attempts_nonneg" CHECK ("failed_login_attempts" >= 0)
);

CREATE TABLE "fxbo_links" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "fxbo_client_id" VARCHAR(128),
  "account_type" "FxboAccountType" NOT NULL DEFAULT 'NONE',
  "account_status" "FxboAccountStatus" NOT NULL DEFAULT 'UNLINKED',
  "ib_partner_ref" VARCHAR(64),
  "last_synced_at" TIMESTAMP(3),
  "next_sync_at" TIMESTAMP(3),
  "sync_error_count" INTEGER NOT NULL DEFAULT 0,
  "last_sync_error_code" VARCHAR(64),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "fxbo_links_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_fxbo_sync_err_nonneg" CHECK ("sync_error_count" >= 0)
);

CREATE TABLE "refresh_tokens" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "token_hash" VARCHAR(128) NOT NULL,
  "family_id" UUID NOT NULL,
  "replaced_by_id" UUID,
  "device_label" VARCHAR(120),
  "ip_hash" VARCHAR(128) NOT NULL,
  "user_agent_hash" VARCHAR(128) NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "revoked_at" TIMESTAMP(3),
  "revoked_reason" VARCHAR(64),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "email_verification_tokens" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "token_hash" VARCHAR(128) NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "used_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "email_verification_tokens_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "password_reset_tokens" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "token_hash" VARCHAR(128) NOT NULL,
  "requested_ip_hash" VARCHAR(128),
  "expires_at" TIMESTAMP(3) NOT NULL,
  "used_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "audit_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "actor_id" UUID,
  "actor_role_code" VARCHAR(64),
  "action" VARCHAR(96) NOT NULL,
  "entity_type" VARCHAR(64) NOT NULL,
  "entity_id" VARCHAR(128),
  "severity" "SecuritySeverity" NOT NULL DEFAULT 'LOW',
  "reason" TEXT,
  "sanitized_metadata" JSONB NOT NULL DEFAULT '{}'::JSONB,
  "ip_hash" VARCHAR(128),
  "user_agent_hash" VARCHAR(128),
  "request_id" VARCHAR(64),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- ============================================================================
-- 2. EDUCATION, COURSES, BOOKS & PROGRESS
-- ============================================================================

CREATE TABLE "instructors" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "bio_ar" TEXT NOT NULL,
  "bio_en" TEXT NOT NULL,
  "specialty_ar" VARCHAR(160) NOT NULL,
  "specialty_en" VARCHAR(160) NOT NULL,
  "avatar_object_key" VARCHAR(255),
  "is_verified" BOOLEAN NOT NULL DEFAULT false,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "instructors_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "course_levels" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" VARCHAR(8) NOT NULL,
  "sort_order" INTEGER NOT NULL,
  "title_ar" VARCHAR(120) NOT NULL,
  "title_en" VARCHAR(120) NOT NULL,
  "description_ar" TEXT NOT NULL,
  "description_en" TEXT NOT NULL,
  "required_tier_code" "AccountTierCode" NOT NULL DEFAULT 'ACADEMY_FREE',
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "course_levels_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_course_levels_sort_pos" CHECK ("sort_order" > 0)
);

CREATE TABLE "courses" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "slug" VARCHAR(140) NOT NULL,
  "title_ar" VARCHAR(200) NOT NULL,
  "title_en" VARCHAR(200) NOT NULL,
  "summary_ar" TEXT NOT NULL,
  "summary_en" TEXT NOT NULL,
  "description_ar" TEXT NOT NULL,
  "description_en" TEXT NOT NULL,
  "level_id" UUID NOT NULL,
  "instructor_id" UUID NOT NULL,
  "prerequisite_course_id" UUID,
  "required_tier" "AccountTierCode" NOT NULL DEFAULT 'ACADEMY_FREE',
  "is_exclusive" BOOLEAN NOT NULL DEFAULT false,
  "publish_status" "PublishStatus" NOT NULL DEFAULT 'DRAFT',
  "thumbnail_key" VARCHAR(255),
  "estimated_minutes" INTEGER NOT NULL DEFAULT 0,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "published_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "courses_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_courses_est_min_nonneg" CHECK ("estimated_minutes" >= 0),
  CONSTRAINT "chk_courses_no_self_prereq" CHECK ("prerequisite_course_id" IS NULL OR "prerequisite_course_id" <> "id")
);

CREATE TABLE "modules" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "course_id" UUID NOT NULL,
  "sort_order" INTEGER NOT NULL,
  "title_ar" VARCHAR(200) NOT NULL,
  "title_en" VARCHAR(200) NOT NULL,
  "description_ar" TEXT,
  "description_en" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "modules_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_modules_sort_pos" CHECK ("sort_order" > 0)
);

CREATE TABLE "video_assets" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "provider" "VideoProvider" NOT NULL,
  "provider_video_id" VARCHAR(180) NOT NULL,
  "title" VARCHAR(200) NOT NULL,
  "status" "VideoAssetStatus" NOT NULL DEFAULT 'UPLOADING',
  "encryption_mode" "VideoEncryptionMode" NOT NULL DEFAULT 'HLS_AES_128',
  "drm_key_reference" VARCHAR(255),
  "duration_seconds" INTEGER NOT NULL DEFAULT 0,
  "available_qualities" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "source_deleted_at" TIMESTAMP(3),
  "error_message" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "video_assets_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_video_assets_dur_nonneg" CHECK ("duration_seconds" >= 0)
);

CREATE TABLE "lessons" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "module_id" UUID NOT NULL,
  "sort_order" INTEGER NOT NULL,
  "title_ar" VARCHAR(200) NOT NULL,
  "title_en" VARCHAR(200) NOT NULL,
  "lesson_type" "LessonType" NOT NULL,
  "duration_seconds" INTEGER NOT NULL DEFAULT 0,
  "video_asset_id" UUID,
  "is_preview" BOOLEAN NOT NULL DEFAULT false,
  "content_ar" TEXT,
  "content_en" TEXT,
  "publish_status" "PublishStatus" NOT NULL DEFAULT 'DRAFT',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "lessons_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_lessons_sort_pos" CHECK ("sort_order" > 0),
  CONSTRAINT "chk_lessons_dur_nonneg" CHECK ("duration_seconds" >= 0)
);

CREATE TABLE "books" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "slug" VARCHAR(140) NOT NULL,
  "title_ar" VARCHAR(200) NOT NULL,
  "title_en" VARCHAR(200) NOT NULL,
  "description_ar" TEXT NOT NULL,
  "description_en" TEXT NOT NULL,
  "author_name" VARCHAR(140) NOT NULL,
  "category" VARCHAR(64) NOT NULL,
  "level_id" UUID,
  "storage_object_key" VARCHAR(255) NOT NULL,
  "cover_object_key" VARCHAR(255),
  "mime_type" VARCHAR(96) NOT NULL DEFAULT 'application/pdf',
  "size_bytes" BIGINT NOT NULL,
  "page_count" INTEGER,
  "watermark_enabled" BOOLEAN NOT NULL DEFAULT true,
  "required_tier" "AccountTierCode" NOT NULL DEFAULT 'ACADEMY_FREE',
  "is_preview" BOOLEAN NOT NULL DEFAULT false,
  "publish_status" "PublishStatus" NOT NULL DEFAULT 'DRAFT',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "books_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_books_size_pos" CHECK ("size_bytes" > 0),
  CONSTRAINT "chk_books_pages_pos" CHECK ("page_count" IS NULL OR "page_count" > 0)
);

CREATE TABLE "enrollments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "course_id" UUID NOT NULL,
  "progress_percent" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "enrolled_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "last_accessed_at" TIMESTAMP(3),
  "completed_at" TIMESTAMP(3),
  CONSTRAINT "enrollments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_enrollments_pct" CHECK ("progress_percent" >= 0 AND "progress_percent" <= 100)
);

CREATE TABLE "lesson_progress" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "lesson_id" UUID NOT NULL,
  "watched_seconds" INTEGER NOT NULL DEFAULT 0,
  "last_position_seconds" INTEGER NOT NULL DEFAULT 0,
  "completion_percent" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "is_completed" BOOLEAN NOT NULL DEFAULT false,
  "completed_at" TIMESTAMP(3),
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "lesson_progress_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_lesson_prog_watched_nn" CHECK ("watched_seconds" >= 0),
  CONSTRAINT "chk_lesson_prog_pos_nn" CHECK ("last_position_seconds" >= 0),
  CONSTRAINT "chk_lesson_prog_pct" CHECK ("completion_percent" >= 0 AND "completion_percent" <= 100)
);

CREATE TABLE "lesson_notes" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "lesson_id" UUID NOT NULL,
  "timestamp_seconds" INTEGER NOT NULL DEFAULT 0,
  "body" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "lesson_notes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_lesson_notes_ts_nn" CHECK ("timestamp_seconds" >= 0)
);

-- ============================================================================
-- 3. VIDEO SECURITY & ANTI-DOWNLOAD
-- ============================================================================

CREATE TABLE "video_access_sessions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "video_asset_id" UUID NOT NULL,
  "token_hash" VARCHAR(128) NOT NULL,
  "ip_hash" VARCHAR(128) NOT NULL,
  "user_agent_hash" VARCHAR(128) NOT NULL,
  "device_fingerprint_hash" VARCHAR(128) NOT NULL,
  "platform" VARCHAR(16) NOT NULL DEFAULT 'WEB',
  "max_concurrent_devices" INTEGER NOT NULL,
  "last_heartbeat_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "revoked_at" TIMESTAMP(3),
  "revoke_reason" VARCHAR(64),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "video_access_sessions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_vid_sess_platform" CHECK ("platform" IN ('WEB', 'ANDROID', 'IOS')),
  CONSTRAINT "chk_vid_sess_max_dev_pos" CHECK ("max_concurrent_devices" > 0)
);

CREATE TABLE "watermark_profiles" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "scope" "WatermarkScope" NOT NULL DEFAULT 'GLOBAL_DEFAULT',
  "course_id" UUID,
  "lesson_id" UUID,
  "name" VARCHAR(120) NOT NULL,
  "template_text" VARCHAR(255) NOT NULL,
  "opacity" DOUBLE PRECISION NOT NULL DEFAULT 0.28,
  "font_size" INTEGER NOT NULL DEFAULT 14,
  "move_interval_seconds" INTEGER NOT NULL DEFAULT 10,
  "rotation_degrees" INTEGER NOT NULL DEFAULT -18,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "is_default" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "watermark_profiles_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_wm_opacity" CHECK ("opacity" > 0 AND "opacity" <= 1),
  CONSTRAINT "chk_wm_font_size" CHECK ("font_size" BETWEEN 10 AND 48),
  CONSTRAINT "chk_wm_move_interval" CHECK ("move_interval_seconds" BETWEEN 3 AND 120),
  CONSTRAINT "chk_wm_rotation" CHECK ("rotation_degrees" BETWEEN -45 AND 45)
);

CREATE TABLE "video_security_incidents" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID,
  "video_asset_id" UUID,
  "access_session_id" UUID,
  "incident_type" "SecurityIncidentType" NOT NULL,
  "severity" "SecuritySeverity" NOT NULL DEFAULT 'MEDIUM',
  "status" "IncidentStatus" NOT NULL DEFAULT 'OPEN',
  "ip_hash" VARCHAR(128),
  "device_fingerprint_hash" VARCHAR(128),
  "sanitized_details" JSONB NOT NULL DEFAULT '{}'::JSONB,
  "reviewed_by_id" UUID,
  "review_notes" TEXT,
  "reviewed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "video_security_incidents_pkey" PRIMARY KEY ("id")
);

-- ============================================================================
-- 4. QUIZZES & CERTIFICATES
-- ============================================================================

CREATE TABLE "quizzes" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "course_id" UUID NOT NULL,
  "module_id" UUID,
  "title_ar" VARCHAR(200) NOT NULL,
  "title_en" VARCHAR(200) NOT NULL,
  "description_ar" TEXT,
  "description_en" TEXT,
  "duration_minutes" INTEGER NOT NULL DEFAULT 20,
  "pass_score_percent" INTEGER NOT NULL DEFAULT 75,
  "max_attempts" INTEGER DEFAULT 3,
  "shuffle_questions" BOOLEAN NOT NULL DEFAULT true,
  "shuffle_options" BOOLEAN NOT NULL DEFAULT true,
  "show_explanations_after" BOOLEAN NOT NULL DEFAULT true,
  "publish_status" "PublishStatus" NOT NULL DEFAULT 'DRAFT',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "quizzes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_quizzes_dur_pos" CHECK ("duration_minutes" > 0),
  CONSTRAINT "chk_quizzes_pass_pct" CHECK ("pass_score_percent" BETWEEN 0 AND 100),
  CONSTRAINT "chk_quizzes_max_att" CHECK ("max_attempts" IS NULL OR "max_attempts" > 0)
);

CREATE TABLE "questions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "quiz_id" UUID NOT NULL,
  "sort_order" INTEGER NOT NULL,
  "question_type" "QuestionType" NOT NULL DEFAULT 'MCQ',
  "prompt_ar" TEXT NOT NULL,
  "prompt_en" TEXT NOT NULL,
  "explanation_ar" TEXT,
  "explanation_en" TEXT,
  "points" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "questions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_questions_sort_pos" CHECK ("sort_order" > 0),
  CONSTRAINT "chk_questions_points_pos" CHECK ("points" > 0)
);

CREATE TABLE "question_options" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "question_id" UUID NOT NULL,
  "sort_order" INTEGER NOT NULL,
  "label_ar" TEXT NOT NULL,
  "label_en" TEXT NOT NULL,
  "is_correct" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "question_options_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_q_options_sort_pos" CHECK ("sort_order" > 0)
);

CREATE TABLE "quiz_attempts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "quiz_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "attempt_number" INTEGER NOT NULL,
  "status" "QuizAttemptStatus" NOT NULL DEFAULT 'IN_PROGRESS',
  "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "deadline_at" TIMESTAMP(3) NOT NULL,
  "submitted_at" TIMESTAMP(3),
  "earned_points" INTEGER NOT NULL DEFAULT 0,
  "total_points" INTEGER NOT NULL DEFAULT 0,
  "score_percent" DOUBLE PRECISION,
  "passed" BOOLEAN,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "quiz_attempts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_q_att_num_pos" CHECK ("attempt_number" > 0),
  CONSTRAINT "chk_q_att_deadline" CHECK ("deadline_at" > "started_at"),
  CONSTRAINT "chk_q_att_score_pct" CHECK ("score_percent" IS NULL OR ("score_percent" >= 0 AND "score_percent" <= 100)),
  CONSTRAINT "chk_q_att_pts_nonneg" CHECK ("earned_points" >= 0 AND "total_points" >= 0)
);

CREATE TABLE "quiz_answers" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "attempt_id" UUID NOT NULL,
  "question_id" UUID NOT NULL,
  "selected_option_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "is_correct" BOOLEAN,
  "awarded_points" INTEGER NOT NULL DEFAULT 0,
  "answered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "quiz_answers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_q_ans_pts_nonneg" CHECK ("awarded_points" >= 0)
);

CREATE TABLE "certificates" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "serial_code" VARCHAR(64) NOT NULL,
  "verification_hash" VARCHAR(128) NOT NULL,
  "user_id" UUID NOT NULL,
  "course_id" UUID NOT NULL,
  "holder_full_name" VARCHAR(160) NOT NULL,
  "holder_short_name" VARCHAR(80) NOT NULL,
  "public_display_mode" "CertificateDisplayMode" NOT NULL DEFAULT 'FULL_NAME',
  "issued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revoked_at" TIMESTAMP(3),
  "revoke_reason" TEXT,
  "revoked_by_id" UUID,
  "pdf_object_key" VARCHAR(255),
  "pdf_sha256" VARCHAR(128),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "certificates_pkey" PRIMARY KEY ("id")
);

-- ============================================================================
-- 5. LIVE SESSIONS & BOOKINGS
-- ============================================================================

CREATE TABLE "live_sessions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "instructor_id" UUID NOT NULL,
  "title_ar" VARCHAR(200) NOT NULL,
  "title_en" VARCHAR(200) NOT NULL,
  "description_ar" TEXT NOT NULL,
  "description_en" TEXT NOT NULL,
  "start_at" TIMESTAMP(3) NOT NULL,
  "end_at" TIMESTAMP(3) NOT NULL,
  "timezone" VARCHAR(64) NOT NULL DEFAULT 'UTC',
  "capacity" INTEGER NOT NULL,
  "booked_count" INTEGER NOT NULL DEFAULT 0,
  "provider_type" "LiveProviderType" NOT NULL DEFAULT 'INTERNAL_SANDBOX',
  "external_meeting_ref" VARCHAR(255),
  "recording_video_asset_id" UUID,
  "required_tier" "AccountTierCode" NOT NULL DEFAULT 'ACADEMY_FREE',
  "status" "LiveSessionStatus" NOT NULL DEFAULT 'SCHEDULED',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "live_sessions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_live_cap_pos" CHECK ("capacity" > 0),
  CONSTRAINT "chk_live_booked_nonneg" CHECK ("booked_count" >= 0),
  CONSTRAINT "chk_live_booked_le_cap" CHECK ("booked_count" <= "capacity"),
  CONSTRAINT "chk_live_time_range" CHECK ("end_at" > "start_at")
);

CREATE TABLE "session_bookings" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "live_session_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "status" "BookingStatus" NOT NULL DEFAULT 'CONFIRMED',
  "booked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "cancelled_at" TIMESTAMP(3),
  "attended_at" TIMESTAMP(3),
  "attendance_minutes" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "session_bookings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_sess_book_att_min_nn" CHECK ("attendance_minutes" >= 0)
);

-- ============================================================================
-- 6. CMS, REGULATORY LICENSES, WEBHOOKS & NOTIFICATIONS
-- ============================================================================

CREATE TABLE "cms_sections" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "key" VARCHAR(80) NOT NULL,
  "title_ar" VARCHAR(200) NOT NULL,
  "title_en" VARCHAR(200) NOT NULL,
  "payload_json" JSONB NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "publish_status" "PublishStatus" NOT NULL DEFAULT 'PUBLISHED',
  "published_at" TIMESTAMP(3),
  "updated_by_id" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cms_sections_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_cms_version_pos" CHECK ("version" > 0)
);

CREATE TABLE "regulatory_licenses" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" VARCHAR(48) NOT NULL,
  "sort_order" INTEGER NOT NULL,
  "jurisdiction_ar" VARCHAR(120) NOT NULL,
  "jurisdiction_en" VARCHAR(120) NOT NULL,
  "entity_name" VARCHAR(200) NOT NULL,
  "regulator_label_ar" VARCHAR(200) NOT NULL,
  "regulator_label_en" VARCHAR(200) NOT NULL,
  "license_number" VARCHAR(96) NOT NULL,
  "registered_address" TEXT,
  "is_primary_four" BOOLEAN NOT NULL DEFAULT true,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "regulatory_licenses_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "webhook_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "source" "WebhookSource" NOT NULL DEFAULT 'FXBO',
  "idempotency_key" VARCHAR(160) NOT NULL,
  "event_type" VARCHAR(120) NOT NULL,
  "signature_valid" BOOLEAN NOT NULL,
  "status" "WebhookStatus" NOT NULL DEFAULT 'PENDING',
  "retry_count" INTEGER NOT NULL DEFAULT 0,
  "sanitized_payload" JSONB NOT NULL DEFAULT '{}'::JSONB,
  "processed_at" TIMESTAMP(3),
  "last_error" TEXT,
  "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "webhook_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_webhook_retry_nonneg" CHECK ("retry_count" >= 0)
);

CREATE TABLE "notifications" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "type" "NotificationType" NOT NULL,
  "title_ar" VARCHAR(200) NOT NULL,
  "title_en" VARCHAR(200) NOT NULL,
  "body_ar" TEXT NOT NULL,
  "body_en" TEXT NOT NULL,
  "action_path" VARCHAR(255),
  "read_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- ============================================================================
-- UNIQUE & STANDARD INDEXES (All <= 63 chars)
-- ============================================================================

CREATE UNIQUE INDEX "uq_roles_code" ON "roles"("code");
CREATE UNIQUE INDEX "uq_permissions_code" ON "permissions"("code");
CREATE INDEX "idx_permissions_resource" ON "permissions"("resource");
CREATE INDEX "idx_role_perms_perm_id" ON "role_permissions"("permission_id");

CREATE UNIQUE INDEX "uq_account_tiers_code" ON "account_tiers"("code");
CREATE UNIQUE INDEX "uq_account_tiers_rank" ON "account_tiers"("rank");
CREATE UNIQUE INDEX "uq_tier_entitlements_tier" ON "tier_entitlements"("tier_id");

CREATE UNIQUE INDEX "uq_users_academy_id" ON "users"("academy_id");
CREATE UNIQUE INDEX "uq_users_email" ON "users"("email");
CREATE INDEX "idx_users_role_id" ON "users"("role_id");
CREATE INDEX "idx_users_account_tier_id" ON "users"("account_tier_id");
CREATE INDEX "idx_users_status" ON "users"("status");
CREATE INDEX "idx_users_created_at" ON "users"("created_at");

CREATE UNIQUE INDEX "uq_fxbo_links_user_id" ON "fxbo_links"("user_id");
CREATE UNIQUE INDEX "uq_fxbo_links_client_id" ON "fxbo_links"("fxbo_client_id");
CREATE INDEX "idx_fxbo_links_status" ON "fxbo_links"("account_status");
CREATE INDEX "idx_fxbo_links_type" ON "fxbo_links"("account_type");
CREATE INDEX "idx_fxbo_links_synced_at" ON "fxbo_links"("last_synced_at");

CREATE UNIQUE INDEX "uq_refresh_tokens_hash" ON "refresh_tokens"("token_hash");
CREATE UNIQUE INDEX "uq_refresh_tokens_replaced" ON "refresh_tokens"("replaced_by_id");
CREATE INDEX "idx_refresh_tokens_user" ON "refresh_tokens"("user_id");
CREATE INDEX "idx_refresh_tokens_family" ON "refresh_tokens"("family_id");
CREATE INDEX "idx_refresh_tokens_exp" ON "refresh_tokens"("expires_at");

CREATE UNIQUE INDEX "uq_email_ver_tok_hash" ON "email_verification_tokens"("token_hash");
CREATE INDEX "idx_email_ver_tok_user" ON "email_verification_tokens"("user_id");
CREATE INDEX "idx_email_ver_tok_exp" ON "email_verification_tokens"("expires_at");

CREATE UNIQUE INDEX "uq_pwd_reset_tok_hash" ON "password_reset_tokens"("token_hash");
CREATE INDEX "idx_pwd_reset_tok_user" ON "password_reset_tokens"("user_id");
CREATE INDEX "idx_pwd_reset_tok_exp" ON "password_reset_tokens"("expires_at");

CREATE INDEX "idx_audit_logs_actor" ON "audit_logs"("actor_id");
CREATE INDEX "idx_audit_logs_entity" ON "audit_logs"("entity_type", "entity_id");
CREATE INDEX "idx_audit_logs_action" ON "audit_logs"("action");
CREATE INDEX "idx_audit_logs_severity" ON "audit_logs"("severity");
CREATE INDEX "idx_audit_logs_created_at" ON "audit_logs"("created_at");

CREATE UNIQUE INDEX "uq_instructors_user_id" ON "instructors"("user_id");
CREATE INDEX "idx_instructors_active" ON "instructors"("is_active", "is_verified");

CREATE UNIQUE INDEX "uq_course_levels_code" ON "course_levels"("code");
CREATE UNIQUE INDEX "uq_course_levels_sort" ON "course_levels"("sort_order");

CREATE UNIQUE INDEX "uq_courses_slug" ON "courses"("slug");
CREATE INDEX "idx_courses_level_id" ON "courses"("level_id");
CREATE INDEX "idx_courses_instructor_id" ON "courses"("instructor_id");
CREATE INDEX "idx_courses_pub_tier" ON "courses"("publish_status", "required_tier");
CREATE INDEX "idx_courses_sort_order" ON "courses"("sort_order");

CREATE UNIQUE INDEX "uq_modules_course_sort" ON "modules"("course_id", "sort_order");
CREATE INDEX "idx_modules_course_id" ON "modules"("course_id");

CREATE UNIQUE INDEX "uq_video_assets_prov_vid" ON "video_assets"("provider", "provider_video_id");
CREATE INDEX "idx_video_assets_status" ON "video_assets"("status");

CREATE UNIQUE INDEX "uq_lessons_module_sort" ON "lessons"("module_id", "sort_order");
CREATE INDEX "idx_lessons_module_id" ON "lessons"("module_id");
CREATE INDEX "idx_lessons_video_asset" ON "lessons"("video_asset_id");
CREATE INDEX "idx_lessons_prev_pub" ON "lessons"("is_preview", "publish_status");

CREATE UNIQUE INDEX "uq_books_slug" ON "books"("slug");
CREATE INDEX "idx_books_level_id" ON "books"("level_id");
CREATE INDEX "idx_books_category" ON "books"("category");
CREATE INDEX "idx_books_pub_tier" ON "books"("publish_status", "required_tier");

CREATE UNIQUE INDEX "uq_enrollments_usr_crs" ON "enrollments"("user_id", "course_id");
CREATE INDEX "idx_enrollments_course" ON "enrollments"("course_id");
CREATE INDEX "idx_enrollments_usr_comp" ON "enrollments"("user_id", "completed_at");

CREATE UNIQUE INDEX "uq_lesson_prog_usr_lsn" ON "lesson_progress"("user_id", "lesson_id");
CREATE INDEX "idx_lesson_prog_lesson" ON "lesson_progress"("lesson_id");

CREATE INDEX "idx_lesson_notes_usr_lsn" ON "lesson_notes"("user_id", "lesson_id");

CREATE UNIQUE INDEX "uq_vid_acc_sess_tok_hash" ON "video_access_sessions"("token_hash");
CREATE INDEX "idx_vid_acc_sess_active" ON "video_access_sessions"("user_id", "revoked_at", "expires_at");
CREATE INDEX "idx_vid_acc_sess_asset" ON "video_access_sessions"("video_asset_id");
CREATE INDEX "idx_vid_acc_sess_device" ON "video_access_sessions"("device_fingerprint_hash");

CREATE INDEX "idx_wm_profiles_scope" ON "watermark_profiles"("scope", "enabled");
CREATE INDEX "idx_wm_profiles_course" ON "watermark_profiles"("course_id");
CREATE INDEX "idx_wm_profiles_lesson" ON "watermark_profiles"("lesson_id");

CREATE INDEX "idx_vid_inc_usr_status" ON "video_security_incidents"("user_id", "status");
CREATE INDEX "idx_vid_inc_type_sev" ON "video_security_incidents"("incident_type", "severity");
CREATE INDEX "idx_vid_inc_created_at" ON "video_security_incidents"("created_at");

CREATE INDEX "idx_quizzes_course_id" ON "quizzes"("course_id");
CREATE INDEX "idx_quizzes_module_id" ON "quizzes"("module_id");

CREATE UNIQUE INDEX "uq_questions_quiz_sort" ON "questions"("quiz_id", "sort_order");
CREATE INDEX "idx_questions_quiz_id" ON "questions"("quiz_id");

CREATE UNIQUE INDEX "uq_q_options_q_sort" ON "question_options"("question_id", "sort_order");
CREATE INDEX "idx_q_options_question" ON "question_options"("question_id");

CREATE UNIQUE INDEX "uq_q_att_quiz_usr_num" ON "quiz_attempts"("quiz_id", "user_id", "attempt_number");
CREATE INDEX "idx_q_att_user_status" ON "quiz_attempts"("user_id", "status");
CREATE INDEX "idx_q_att_quiz_id" ON "quiz_attempts"("quiz_id");

CREATE UNIQUE INDEX "uq_q_ans_attempt_q" ON "quiz_answers"("attempt_id", "question_id");
CREATE INDEX "idx_q_ans_question_id" ON "quiz_answers"("question_id");

CREATE UNIQUE INDEX "uq_certs_serial_code" ON "certificates"("serial_code");
CREATE UNIQUE INDEX "uq_certs_verif_hash" ON "certificates"("verification_hash");
CREATE INDEX "idx_certs_user_id" ON "certificates"("user_id");
CREATE INDEX "idx_certs_course_id" ON "certificates"("course_id");
CREATE INDEX "idx_certs_revoked_at" ON "certificates"("revoked_at");

CREATE INDEX "idx_live_sess_instructor" ON "live_sessions"("instructor_id");
CREATE INDEX "idx_live_sess_start_stat" ON "live_sessions"("start_at", "status");
CREATE INDEX "idx_live_sess_req_tier" ON "live_sessions"("required_tier");

CREATE UNIQUE INDEX "uq_sess_book_sess_usr" ON "session_bookings"("live_session_id", "user_id");
CREATE INDEX "idx_sess_book_usr_status" ON "session_bookings"("user_id", "status");

CREATE UNIQUE INDEX "uq_cms_sections_key" ON "cms_sections"("key");
CREATE INDEX "idx_cms_sections_status" ON "cms_sections"("publish_status");

CREATE UNIQUE INDEX "uq_reg_licenses_code" ON "regulatory_licenses"("code");
CREATE INDEX "idx_reg_licenses_sort" ON "regulatory_licenses"("sort_order", "is_active");

CREATE UNIQUE INDEX "uq_webhook_events_idem" ON "webhook_events"("idempotency_key");
CREATE INDEX "idx_webhook_events_src_st" ON "webhook_events"("source", "status");
CREATE INDEX "idx_webhook_events_type" ON "webhook_events"("event_type");
CREATE INDEX "idx_webhook_events_rcvd" ON "webhook_events"("received_at");

CREATE INDEX "idx_notifications_usr_rd" ON "notifications"("user_id", "read_at");
CREATE INDEX "idx_notifications_crtd" ON "notifications"("created_at");

-- ============================================================================
-- FOREIGN KEY CONSTRAINTS (All <= 63 chars)
-- ============================================================================

ALTER TABLE "role_permissions"
  ADD CONSTRAINT "fk_role_perms_role" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_role_perms_perm" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "tier_entitlements"
  ADD CONSTRAINT "fk_tier_ent_tier" FOREIGN KEY ("tier_id") REFERENCES "account_tiers"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_tier_ent_updated_by" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "users"
  ADD CONSTRAINT "fk_users_role" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_users_account_tier" FOREIGN KEY ("account_tier_id") REFERENCES "account_tiers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "fxbo_links"
  ADD CONSTRAINT "fk_fxbo_links_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "refresh_tokens"
  ADD CONSTRAINT "fk_refresh_tok_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_refresh_tok_replaced" FOREIGN KEY ("replaced_by_id") REFERENCES "refresh_tokens"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "email_verification_tokens"
  ADD CONSTRAINT "fk_email_ver_tok_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "password_reset_tokens"
  ADD CONSTRAINT "fk_pwd_reset_tok_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "audit_logs"
  ADD CONSTRAINT "fk_audit_logs_actor" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "instructors"
  ADD CONSTRAINT "fk_instructors_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "courses"
  ADD CONSTRAINT "fk_courses_level" FOREIGN KEY ("level_id") REFERENCES "course_levels"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_courses_instructor" FOREIGN KEY ("instructor_id") REFERENCES "instructors"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_courses_prereq" FOREIGN KEY ("prerequisite_course_id") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "modules"
  ADD CONSTRAINT "fk_modules_course" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "lessons"
  ADD CONSTRAINT "fk_lessons_module" FOREIGN KEY ("module_id") REFERENCES "modules"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_lessons_video_asset" FOREIGN KEY ("video_asset_id") REFERENCES "video_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "books"
  ADD CONSTRAINT "fk_books_level" FOREIGN KEY ("level_id") REFERENCES "course_levels"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "enrollments"
  ADD CONSTRAINT "fk_enrollments_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_enrollments_course" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "lesson_progress"
  ADD CONSTRAINT "fk_lesson_prog_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_lesson_prog_lesson" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "lesson_notes"
  ADD CONSTRAINT "fk_lesson_notes_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_lesson_notes_lesson" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "video_access_sessions"
  ADD CONSTRAINT "fk_vid_acc_sess_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_vid_acc_sess_asset" FOREIGN KEY ("video_asset_id") REFERENCES "video_assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "watermark_profiles"
  ADD CONSTRAINT "fk_wm_profiles_course" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_wm_profiles_lesson" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "video_security_incidents"
  ADD CONSTRAINT "fk_vid_inc_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_vid_inc_asset" FOREIGN KEY ("video_asset_id") REFERENCES "video_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_vid_inc_session" FOREIGN KEY ("access_session_id") REFERENCES "video_access_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_vid_inc_reviewer" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "quizzes"
  ADD CONSTRAINT "fk_quizzes_course" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_quizzes_module" FOREIGN KEY ("module_id") REFERENCES "modules"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "questions"
  ADD CONSTRAINT "fk_questions_quiz" FOREIGN KEY ("quiz_id") REFERENCES "quizzes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "question_options"
  ADD CONSTRAINT "fk_q_options_question" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "quiz_attempts"
  ADD CONSTRAINT "fk_q_att_quiz" FOREIGN KEY ("quiz_id") REFERENCES "quizzes"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_q_att_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "quiz_answers"
  ADD CONSTRAINT "fk_q_ans_attempt" FOREIGN KEY ("attempt_id") REFERENCES "quiz_attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_q_ans_question" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "certificates"
  ADD CONSTRAINT "fk_certs_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_certs_course" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_certs_revoked_by" FOREIGN KEY ("revoked_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "live_sessions"
  ADD CONSTRAINT "fk_live_sess_instructor" FOREIGN KEY ("instructor_id") REFERENCES "instructors"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_live_sess_rec_asset" FOREIGN KEY ("recording_video_asset_id") REFERENCES "video_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "session_bookings"
  ADD CONSTRAINT "fk_sess_book_session" FOREIGN KEY ("live_session_id") REFERENCES "live_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_sess_book_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "cms_sections"
  ADD CONSTRAINT "fk_cms_updated_by" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "notifications"
  ADD CONSTRAINT "fk_notifications_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
