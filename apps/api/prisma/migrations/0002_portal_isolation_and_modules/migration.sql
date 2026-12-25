-- INFINOX Trading Academy — Migration 0002: Portal Isolation & Expanded Operational Modules
-- Matches apps/api/prisma/schema.prisma exactly.
-- All identifiers strictly <= 63 characters for PostgreSQL compatibility.
-- Security invariants: ZERO raw/MP4 video URLs, ZERO unencrypted KYC docs/IBANs/trading passwords.

-- ============================================================================
-- 1. EXTEND EXISTING ENUMS
-- ============================================================================

ALTER TYPE "QuestionType" ADD VALUE IF NOT EXISTS 'ESSAY';
ALTER TYPE "QuizAttemptStatus" ADD VALUE IF NOT EXISTS 'PENDING_MANUAL_REVIEW';
ALTER TYPE "BookingStatus" ADD VALUE IF NOT EXISTS 'NO_SHOW';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'ANNOUNCEMENT';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'SUPPORT_TICKET';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'KYC_UPDATE';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'BACKUP_ALERT';

-- ============================================================================
-- 2. NEW ENUMS
-- ============================================================================

CREATE TYPE "PortalType" AS ENUM ('ADMINISTRATION', 'INSTRUCTORS', 'CLIENTS');
CREATE TYPE "ThemeMode" AS ENUM ('DARK', 'LIGHT');
CREATE TYPE "TradingAccountSubtype" AS ENUM ('DEMO', 'STP', 'ECN', 'PAMM', 'SWAP_FREE');
CREATE TYPE "KycStatus" AS ENUM ('NOT_STARTED', 'PENDING', 'VERIFIED', 'REJECTED', 'EXPIRED');
CREATE TYPE "ReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'HIDDEN');
CREATE TYPE "QuestionStatus" AS ENUM ('OPEN', 'ANSWERED', 'CLOSED');
CREATE TYPE "TicketPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');
CREATE TYPE "TicketStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'WAITING_USER', 'RESOLVED', 'CLOSED');
CREATE TYPE "BackupJobType" AS ENUM ('BACKUP', 'RESTORE_TEST', 'RESTORE');
CREATE TYPE "BackupTriggerType" AS ENUM ('SCHEDULED', 'MANUAL_SUPER_ADMIN');
CREATE TYPE "BackupStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED');
CREATE TYPE "AnnouncementTarget" AS ENUM ('ALL_PORTALS', 'ADMINISTRATION', 'INSTRUCTORS', 'CLIENTS');
CREATE TYPE "LoyaltyEventType" AS ENUM (
  'LESSON_COMPLETED',
  'QUIZ_PASSED',
  'COURSE_COMPLETED',
  'CONTEST_REWARD',
  'ADMIN_ADJUSTMENT'
);
CREATE TYPE "TradingPlatformCode" AS ENUM ('MT4', 'MT5', 'IX_APP', 'IX_SOCIAL');
CREATE TYPE "TradingToolType" AS ENUM ('PIP_VALUE', 'MARGIN_CALCULATOR', 'SPREAD_COST');
CREATE TYPE "InstructorComplianceStatus" AS ENUM ('ON_TIME', 'LATE', 'ABSENT', 'EXCUSED');

-- ============================================================================
-- 3. ALTER EXISTING TABLES
-- ============================================================================

ALTER TABLE "users"
  ADD COLUMN "preferred_theme" "ThemeMode" NOT NULL DEFAULT 'DARK';

ALTER TABLE "fxbo_links"
  ADD COLUMN "trading_account_type" "TradingAccountSubtype" NOT NULL DEFAULT 'DEMO',
  ADD COLUMN "kyc_sync_status" VARCHAR(48);

CREATE INDEX "idx_fxbo_links_trad_type" ON "fxbo_links"("trading_account_type");

ALTER TABLE "refresh_tokens"
  ADD COLUMN "portal_type" "PortalType" NOT NULL DEFAULT 'CLIENTS';

CREATE INDEX "idx_refresh_tok_usr_prt" ON "refresh_tokens"("user_id", "portal_type", "revoked_at");
CREATE INDEX "idx_refresh_tok_prt_exp" ON "refresh_tokens"("portal_type", "expires_at");

ALTER TABLE "courses"
  ADD COLUMN "target_platforms" "TradingPlatformCode"[] NOT NULL DEFAULT ARRAY['MT4', 'MT5']::"TradingPlatformCode"[];

ALTER TABLE "quiz_answers"
  ADD COLUMN "essay_response" TEXT,
  ADD COLUMN "instructor_feedback" TEXT,
  ADD COLUMN "graded_by_id" UUID,
  ADD COLUMN "graded_at" TIMESTAMP(3);

CREATE INDEX "idx_q_ans_graded_by" ON "quiz_answers"("graded_by_id");

ALTER TABLE "quiz_answers"
  ADD CONSTRAINT "fk_q_ans_graded_by"
  FOREIGN KEY ("graded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ============================================================================
-- 4. NEW TABLES
-- ============================================================================

CREATE TABLE "kyc_records" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "status" "KycStatus" NOT NULL DEFAULT 'NOT_STARTED',
  "provider_name" VARCHAR(64) NOT NULL DEFAULT 'FXBACKOFFICE',
  "external_kyc_ref" VARCHAR(128),
  "isolated_encrypted_storage_ref" VARCHAR(255),
  "sanitized_reject_reason" TEXT,
  "require_verified_for_advanced" BOOLEAN NOT NULL DEFAULT false,
  "manual_edit_locked" BOOLEAN NOT NULL DEFAULT true,
  "reviewed_by_id" UUID,
  "fxbo_synced_at" TIMESTAMP(3),
  "verified_at" TIMESTAMP(3),
  "expires_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "kyc_records_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "instructor_contracts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "instructor_id" UUID NOT NULL,
  "contract_title" VARCHAR(160) NOT NULL,
  "revenue_share_pct" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "fixed_retainer_usd" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "terms_notes" TEXT,
  "effective_from" TIMESTAMP(3) NOT NULL,
  "effective_to" TIMESTAMP(3),
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "approved_by_id" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "instructor_contracts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_inst_contract_rev_pct" CHECK ("revenue_share_pct" >= 0 AND "revenue_share_pct" <= 100),
  CONSTRAINT "chk_inst_contract_retainer" CHECK ("fixed_retainer_usd" >= 0)
);

CREATE TABLE "instructor_attendance_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "live_session_id" UUID NOT NULL,
  "instructor_id" UUID NOT NULL,
  "joined_at" TIMESTAMP(3),
  "left_at" TIMESTAMP(3),
  "duration_minutes" INTEGER NOT NULL DEFAULT 0,
  "compliance_status" "InstructorComplianceStatus" NOT NULL DEFAULT 'ON_TIME',
  "notes" TEXT,
  "reviewed_by_id" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "instructor_attendance_logs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "instructor_ratings" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "instructor_id" UUID NOT NULL,
  "student_user_id" UUID NOT NULL,
  "course_id" UUID,
  "live_session_id" UUID,
  "rating" INTEGER NOT NULL,
  "comment" TEXT,
  "status" "ReviewStatus" NOT NULL DEFAULT 'PENDING',
  "moderated_by_id" UUID,
  "moderated_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "instructor_ratings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_instructor_rating_range" CHECK ("rating" BETWEEN 1 AND 5)
);

CREATE TABLE "course_reviews" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "course_id" UUID NOT NULL,
  "student_user_id" UUID NOT NULL,
  "rating" INTEGER NOT NULL,
  "comment" TEXT,
  "status" "ReviewStatus" NOT NULL DEFAULT 'PENDING',
  "moderated_by_id" UUID,
  "moderated_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "course_reviews_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_course_review_range" CHECK ("rating" BETWEEN 1 AND 5)
);

CREATE TABLE "student_questions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "course_id" UUID NOT NULL,
  "lesson_id" UUID,
  "instructor_id" UUID NOT NULL,
  "student_user_id" UUID NOT NULL,
  "question_text" TEXT NOT NULL,
  "answer_text" TEXT,
  "status" "QuestionStatus" NOT NULL DEFAULT 'OPEN',
  "answered_by_id" UUID,
  "answered_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "student_questions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "backup_policies" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "name" VARCHAR(80) NOT NULL,
  "cron_expression" VARCHAR(64) NOT NULL DEFAULT '15 2 * * *',
  "retention_days" INTEGER NOT NULL DEFAULT 30,
  "encryption_enabled" BOOLEAN NOT NULL DEFAULT true,
  "destination_bucket" VARCHAR(128) NOT NULL DEFAULT 'private-backups',
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "last_run_at" TIMESTAMP(3),
  "updated_by_id" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "backup_policies_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chk_backup_retention_days" CHECK ("retention_days" >= 1 AND "retention_days" <= 3650)
);

CREATE TABLE "backup_jobs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "policy_id" UUID,
  "job_type" "BackupJobType" NOT NULL DEFAULT 'BACKUP',
  "trigger_type" "BackupTriggerType" NOT NULL DEFAULT 'MANUAL_SUPER_ADMIN',
  "status" "BackupStatus" NOT NULL DEFAULT 'QUEUED',
  "size_bytes" BIGINT,
  "checksum_sha256" VARCHAR(128),
  "encrypted" BOOLEAN NOT NULL DEFAULT true,
  "private_object_key" VARCHAR(255),
  "target_source_job_id" UUID,
  "error_summary" TEXT,
  "requested_by_id" UUID,
  "step_up_mfa_verified_at" TIMESTAMP(3),
  "started_at" TIMESTAMP(3),
  "finished_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "backup_jobs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "support_tickets" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "ticket_number" VARCHAR(32) NOT NULL,
  "portal_type" "PortalType" NOT NULL,
  "requester_id" UUID NOT NULL,
  "assigned_agent_id" UUID,
  "priority" "TicketPriority" NOT NULL DEFAULT 'MEDIUM',
  "status" "TicketStatus" NOT NULL DEFAULT 'OPEN',
  "category" VARCHAR(64) NOT NULL DEFAULT 'GENERAL',
  "subject" VARCHAR(200) NOT NULL,
  "external_service_desk_ref" VARCHAR(128),
  "resolved_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "support_messages" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "ticket_id" UUID NOT NULL,
  "sender_id" UUID NOT NULL,
  "sender_role_code" VARCHAR(64) NOT NULL,
  "body" TEXT NOT NULL,
  "attachment_storage_key" VARCHAR(255),
  "is_internal_note" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "support_messages_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "announcements" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "title_ar" VARCHAR(200) NOT NULL,
  "title_en" VARCHAR(200) NOT NULL,
  "body_ar" TEXT NOT NULL,
  "body_en" TEXT NOT NULL,
  "target_portal" "AnnouncementTarget" NOT NULL DEFAULT 'CLIENTS',
  "target_tier_code" "AccountTierCode",
  "is_pinned" BOOLEAN NOT NULL DEFAULT false,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "starts_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ends_at" TIMESTAMP(3),
  "created_by_id" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "announcements_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "loyalty_settings" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "key" VARCHAR(48) NOT NULL DEFAULT 'DEFAULT',
  "is_enabled" BOOLEAN NOT NULL DEFAULT true,
  "contests_enabled" BOOLEAN NOT NULL DEFAULT false,
  "points_per_lesson" INTEGER NOT NULL DEFAULT 10,
  "points_per_quiz_pass" INTEGER NOT NULL DEFAULT 25,
  "points_per_course_complete" INTEGER NOT NULL DEFAULT 100,
  "active_contest_title_ar" VARCHAR(200),
  "active_contest_title_en" VARCHAR(200),
  "updated_by_id" UUID,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "loyalty_settings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "loyalty_point_ledger" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "event_type" "LoyaltyEventType" NOT NULL,
  "points_delta" INTEGER NOT NULL,
  "balance_after" INTEGER NOT NULL,
  "badge_code" VARCHAR(64),
  "reference_type" VARCHAR(48),
  "reference_id" VARCHAR(128),
  "note" VARCHAR(255),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "loyalty_point_ledger_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "trading_tool_calculation_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "tool_type" "TradingToolType" NOT NULL,
  "symbol" VARCHAR(24) NOT NULL,
  "inputs_json" JSONB NOT NULL,
  "outputs_json" JSONB NOT NULL,
  "note" VARCHAR(200),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "trading_tool_calculation_logs_pkey" PRIMARY KEY ("id")
);

-- ============================================================================
-- 5. UNIQUE CONSTRAINTS & INDEXES (All <= 63 chars)
-- ============================================================================

CREATE UNIQUE INDEX "uq_kyc_records_user_id" ON "kyc_records"("user_id");
CREATE INDEX "idx_kyc_records_status" ON "kyc_records"("status");
CREATE INDEX "idx_kyc_records_ext_ref" ON "kyc_records"("external_kyc_ref");

CREATE INDEX "idx_inst_contracts_active" ON "instructor_contracts"("instructor_id", "is_active");

CREATE UNIQUE INDEX "uq_inst_att_sess_inst" ON "instructor_attendance_logs"("live_session_id", "instructor_id");
CREATE INDEX "idx_inst_att_inst_comp" ON "instructor_attendance_logs"("instructor_id", "compliance_status");

CREATE INDEX "idx_inst_ratings_inst_st" ON "instructor_ratings"("instructor_id", "status");
CREATE INDEX "idx_inst_ratings_student" ON "instructor_ratings"("student_user_id");
CREATE UNIQUE INDEX "uq_inst_rate_course_once"
  ON "instructor_ratings"("instructor_id", "student_user_id", "course_id")
  WHERE "course_id" IS NOT NULL;
CREATE UNIQUE INDEX "uq_inst_rate_sess_once"
  ON "instructor_ratings"("instructor_id", "student_user_id", "live_session_id")
  WHERE "live_session_id" IS NOT NULL;

CREATE UNIQUE INDEX "uq_course_rev_crs_usr" ON "course_reviews"("course_id", "student_user_id");
CREATE INDEX "idx_course_rev_crs_st" ON "course_reviews"("course_id", "status");

CREATE INDEX "idx_stud_q_inst_st" ON "student_questions"("instructor_id", "status");
CREATE INDEX "idx_stud_q_crs_st" ON "student_questions"("course_id", "status");
CREATE INDEX "idx_stud_q_student" ON "student_questions"("student_user_id");

CREATE UNIQUE INDEX "uq_backup_policies_name" ON "backup_policies"("name");
CREATE INDEX "idx_backup_jobs_st_type" ON "backup_jobs"("status", "job_type");
CREATE INDEX "idx_backup_jobs_crtd" ON "backup_jobs"("created_at");

CREATE UNIQUE INDEX "uq_support_tickets_num" ON "support_tickets"("ticket_number");
CREATE INDEX "idx_supp_tkt_prt_st" ON "support_tickets"("portal_type", "status");
CREATE INDEX "idx_supp_tkt_req" ON "support_tickets"("requester_id");
CREATE INDEX "idx_supp_tkt_agent" ON "support_tickets"("assigned_agent_id");
CREATE INDEX "idx_supp_msg_tkt_crtd" ON "support_messages"("ticket_id", "created_at");

CREATE INDEX "idx_ann_prt_act_start" ON "announcements"("target_portal", "is_active", "starts_at");

CREATE UNIQUE INDEX "uq_loyalty_settings_key" ON "loyalty_settings"("key");
CREATE INDEX "idx_loyalty_ledger_usr" ON "loyalty_point_ledger"("user_id", "created_at");

CREATE INDEX "idx_trad_tool_logs_usr" ON "trading_tool_calculation_logs"("user_id", "tool_type", "created_at");

-- ============================================================================
-- 6. FOREIGN KEY CONSTRAINTS (All <= 63 chars)
-- ============================================================================

ALTER TABLE "kyc_records"
  ADD CONSTRAINT "fk_kyc_rec_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_kyc_rec_reviewer" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "instructor_contracts"
  ADD CONSTRAINT "fk_inst_ctr_inst" FOREIGN KEY ("instructor_id") REFERENCES "instructors"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_inst_ctr_approver" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "instructor_attendance_logs"
  ADD CONSTRAINT "fk_inst_att_sess" FOREIGN KEY ("live_session_id") REFERENCES "live_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_inst_att_inst" FOREIGN KEY ("instructor_id") REFERENCES "instructors"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_inst_att_rev" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "instructor_ratings"
  ADD CONSTRAINT "fk_inst_rate_inst" FOREIGN KEY ("instructor_id") REFERENCES "instructors"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_inst_rate_student" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_inst_rate_course" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_inst_rate_sess" FOREIGN KEY ("live_session_id") REFERENCES "live_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_inst_rate_mod" FOREIGN KEY ("moderated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "course_reviews"
  ADD CONSTRAINT "fk_crs_rev_course" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_crs_rev_student" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_crs_rev_mod" FOREIGN KEY ("moderated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "student_questions"
  ADD CONSTRAINT "fk_stud_q_course" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_stud_q_lesson" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_stud_q_inst" FOREIGN KEY ("instructor_id") REFERENCES "instructors"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_stud_q_student" FOREIGN KEY ("student_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_stud_q_ans_by" FOREIGN KEY ("answered_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "backup_policies"
  ADD CONSTRAINT "fk_bkp_pol_upd_by" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "backup_jobs"
  ADD CONSTRAINT "fk_bkp_job_policy" FOREIGN KEY ("policy_id") REFERENCES "backup_policies"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_bkp_job_req_by" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "support_tickets"
  ADD CONSTRAINT "fk_supp_tkt_req" FOREIGN KEY ("requester_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_supp_tkt_agent" FOREIGN KEY ("assigned_agent_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "support_messages"
  ADD CONSTRAINT "fk_supp_msg_tkt" FOREIGN KEY ("ticket_id") REFERENCES "support_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "fk_supp_msg_sender" FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "announcements"
  ADD CONSTRAINT "fk_ann_created_by" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "loyalty_settings"
  ADD CONSTRAINT "fk_loyal_set_upd_by" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "loyalty_point_ledger"
  ADD CONSTRAINT "fk_loyal_ledg_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "trading_tool_calculation_logs"
  ADD CONSTRAINT "fk_trad_tool_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
