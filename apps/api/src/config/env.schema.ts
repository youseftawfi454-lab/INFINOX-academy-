import { z } from 'zod';

const booleanFromString = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((value) => value === true || value === 'true' || value === '1');

const baseEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('production'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  APP_NAME: z.string().min(3).max(120).default('INFINOX Trading Academy API'),
  CORS_ALLOWED_ORIGINS: z
    .string()
    .min(1)
    .transform((raw) =>
      raw
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ENABLE_SWAGGER: booleanFromString.default(false),
  COOKIE_DOMAIN: z.string().optional().default(''),
  TRUST_PROXY: booleanFromString.default(false),

  DATABASE_URL: z
    .string()
    .min(10)
    .refine(
      (url) => url.startsWith('postgresql://') || url.startsWith('postgres://'),
      'DATABASE_URL must be a PostgreSQL connection string',
    ),
  REDIS_URL: z
    .string()
    .min(8)
    .refine(
      (url) => url.startsWith('redis://') || url.startsWith('rediss://'),
      'REDIS_URL must be a valid Redis connection string',
    ),

  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_ACCESS_TTL: z.string().min(2).default('15m'),
  JWT_ISSUER: z.string().min(3).default('infinox-academy-api'),
  JWT_AUDIENCE: z.string().min(3).default('infinox-academy-clients'),
  JWT_AUDIENCE_ADMIN: z.string().min(3).default('infinox-academy-admin'),
  JWT_AUDIENCE_INSTRUCTOR: z.string().min(3).default('infinox-academy-instructor'),
  JWT_AUDIENCE_CLIENT: z.string().min(3).default('infinox-academy-client'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(14),
  REFRESH_TOKEN_TTL_DAYS_STAFF: z.coerce.number().int().min(1).max(30).default(7),

  HASH_PEPPER_SECRET: z.string().min(32, 'HASH_PEPPER_SECRET must be at least 32 characters'),
  MFA_ENCRYPTION_KEY_HEX: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, 'MFA_ENCRYPTION_KEY_HEX must be exactly 64 hex characters (32 bytes)'),
  TOTP_ISSUER: z.string().min(3).max(80).default('INFINOX Trading Academy'),

  FXBO_ADAPTER_MODE: z.enum(['sandbox_contract', 'webhook_and_api']).default('sandbox_contract'),
  VIDEO_PROVIDER_MODE: z.enum(['sandbox_mock', 'hls_aes_128', 'multi_drm']).default('sandbox_mock'),
  EMAIL_PROVIDER_MODE: z.enum(['sandbox_mock', 'smtp', 'ses']).default('sandbox_mock'),
  FXBO_BASE_URL: z.string().optional().default(''),
  FXBO_API_KEY: z.string().optional().default(''),
  FXBO_WEBHOOK_SECRET: z.string().optional().default(''),
  FXBO_SSO_REDIRECT_URI: z.string().optional().default(''),
  FXBO_CLIENT_API_BASE_URL: z.string().optional().default(''),
  FXBO_CLIENT_API_KEY: z.string().optional().default(''),
  FXBO_PATH_CLIENT_WIDGET_TOKEN: z.string().optional().default(''),
  FXBO_HTTP_TIMEOUT_MS: z.coerce.number().int().min(500).max(30000).default(5000),
  FXBO_HTTP_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  FXBO_CB_FAILURE_THRESHOLD: z.coerce.number().int().min(1).max(20).default(5),
  FXBO_CB_COOLDOWN_MS: z.coerce.number().int().min(1000).max(300000).default(30000),
  FXBO_WEBHOOK_MAX_RETRIES: z.coerce.number().int().min(1).max(10).default(4),
  FXBO_WEBHOOK_BACKOFF_MS: z.coerce.number().int().min(50).max(60000).default(500),
  FXBO_PATH_ACCOUNT_OPEN: z.string().optional().default(''),
  FXBO_PATH_SSO_AUTHORIZE: z.string().optional().default(''),
  FXBO_PATH_SSO_TOKEN_EXCHANGE: z.string().optional().default(''),
  FXBO_PATH_CLIENT_STATUS: z.string().optional().default(''),
  FXBO_PATH_CLIENT_SYNC: z.string().optional().default(''),
  FXBO_PATH_HEALTH: z.string().optional().default(''),

  KYC_STORAGE_MODE: z.enum(['sandbox_isolated', 'fxbo_encrypted']).default('sandbox_isolated'),
  KYC_PRIVATE_PREFIX: z.string().min(3).max(120).default('private/kyc'),

  BACKUP_ENABLED: booleanFromString.default(false),
  BACKUP_DIR: z.string().min(3).max(240).default('/var/backups/infinox-academy'),
  BACKUP_RETENTION_DAYS: z.coerce.number().int().min(1).max(3650).default(30),

  MARKET_INSIGHTS_MODE: z.enum(['sandbox_curated', 'external_feed']).default('sandbox_curated'),
  FXBO_SERVICE_DESK_MODE: z.enum(['internal_only', 'fxbo_sync']).default('internal_only'),

  VIDEO_SESSION_TTL_SECONDS: z.coerce.number().int().min(60).max(900).default(180),
  VIDEO_DEVICE_LIMIT_POLICY: z.enum(['REJECT_NEW', 'REVOKE_OLDEST']).default('REJECT_NEW'),
  VIDEO_STORAGE_DIR: z.string().optional().default(''),
  VIDEO_SIGNING_SECRET: z.string().optional().default(''),
  VIDEO_ALLOWED_ORIGINS: z.string().optional().default(''),
  CLOUDFLARE_STREAM_CUSTOMER_CODE: z.string().optional().default(''),
  CLOUDFLARE_STREAM_SIGNING_SECRET: z.string().optional().default(''),
  MUX_SIGNING_KEY_ID: z.string().optional().default(''),
  MUX_SIGNING_SECRET: z.string().optional().default(''),

  STORAGE_PRIVATE_BUCKET: z.string().optional().default(''),
  STORAGE_ENDPOINT_HOST: z.string().optional().default(''),
  PRIVATE_STORAGE_DIR: z.string().optional().default(''),
  STORAGE_SIGNING_SECRET: z.string().optional().default(''),

  ZOOM_SDK_SECRET: z.string().optional().default(''),
  LIVEKIT_API_SECRET: z.string().optional().default(''),

  // Optional Web Push (VAPID) credentials — server never crashes if unset
  VAPID_PUBLIC_KEY: z.string().optional().default(''),
  VAPID_PRIVATE_KEY: z.string().optional().default(''),
  VAPID_SUBJECT: z.string().optional().default(''),

  RATE_LIMIT_GLOBAL_PER_MIN: z.coerce.number().int().min(10).max(10000).default(120),
  RATE_LIMIT_AUTH_PER_MIN: z.coerce.number().int().min(2).max(100).default(8),
  RATE_LIMIT_RESET_PER_15MIN: z.coerce.number().int().min(1).max(50).default(5),
  RATE_LIMIT_MFA_PER_MIN: z.coerce.number().int().min(2).max(60).default(6),

  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

export type AppEnv = z.infer<typeof baseEnvSchema>;

export function validateEnv(rawEnv: Record<string, unknown>): AppEnv {
  const parsed = baseEnvSchema.safeParse(rawEnv);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration (Fail-Fast):\n${formatted}`);
  }

  const env = parsed.data;

  // Reject wildcard CORS origins in all non-test environments when credentials are used.
  if (env.CORS_ALLOWED_ORIGINS.includes('*')) {
    throw new Error('CORS_ALLOWED_ORIGINS must not contain "*" when cookie credentials are enabled.');
  }

  // Enforce distinct JWT audiences across the three portals.
  const audiences = new Set([
    env.JWT_AUDIENCE_ADMIN,
    env.JWT_AUDIENCE_INSTRUCTOR,
    env.JWT_AUDIENCE_CLIENT,
  ]);
  if (audiences.size !== 3) {
    throw new Error(
      'JWT_AUDIENCE_ADMIN, JWT_AUDIENCE_INSTRUCTOR, and JWT_AUDIENCE_CLIENT must all be distinct.',
    );
  }

  // Strictly forbid mock/sandbox modes and placeholder secrets in production.
  if (env.NODE_ENV === 'production') {
    const violations: string[] = [];

    if (env.FXBO_ADAPTER_MODE === 'sandbox_contract') {
      violations.push('FXBO_ADAPTER_MODE=sandbox_contract is forbidden in production.');
    }
    if (env.VIDEO_PROVIDER_MODE === 'sandbox_mock') {
      violations.push('VIDEO_PROVIDER_MODE=sandbox_mock is forbidden in production.');
    }
    if (env.EMAIL_PROVIDER_MODE === 'sandbox_mock') {
      violations.push('EMAIL_PROVIDER_MODE=sandbox_mock is forbidden in production.');
    }
    if (env.FXBO_ADAPTER_MODE === 'webhook_and_api') {
      if (!env.FXBO_BASE_URL.startsWith('https://')) {
        violations.push('FXBO_BASE_URL must use https:// in production.');
      }
      if (!env.FXBO_API_KEY || env.FXBO_API_KEY.length < 16) {
        violations.push('FXBO_API_KEY must be configured in production.');
      }
      if (!env.FXBO_WEBHOOK_SECRET || env.FXBO_WEBHOOK_SECRET.length < 24) {
        violations.push('FXBO_WEBHOOK_SECRET must be at least 24 characters in production.');
      }
      if (env.FXBO_CLIENT_API_BASE_URL && !env.FXBO_CLIENT_API_BASE_URL.startsWith('https://')) {
        violations.push('FXBO_CLIENT_API_BASE_URL must use https:// in production.');
      }
    }
    if (env.JWT_ACCESS_SECRET.toLowerCase().includes('replace_with')) {
      violations.push('JWT_ACCESS_SECRET still uses a placeholder value.');
    }
    if (env.HASH_PEPPER_SECRET.toLowerCase().includes('replace_with')) {
      violations.push('HASH_PEPPER_SECRET still uses a placeholder value.');
    }
    if (env.CORS_ALLOWED_ORIGINS.some((origin) => !origin.startsWith('https://'))) {
      violations.push('All CORS_ALLOWED_ORIGINS must use https:// in production.');
    }

    if (violations.length > 0) {
      throw new Error(
        `Production security policy violation (Fail-Fast):\n${violations.map((v) => `  - ${v}`).join('\n')}`,
      );
    }
  }

  return env;
}
