import type { ProblemDetailsPayload, ProblemFieldError } from './types';

export function normalizeApiBaseUrl(
  rawValue?: string | null,
  isBrowser = typeof window !== 'undefined',
): string {
  const fallback = isBrowser ? '/api/v1' : 'http://127.0.0.1:4000/api/v1';
  const trimmed = (rawValue ?? '').trim().replace(/\/+$/, '');
  if (!trimmed) {
    return fallback;
  }

  const deduped = trimmed
    .replace(/(\/api\/v1)+$/i, '/api/v1')
    .replace(/(\/v1)+$/i, '/v1');

  if (/\/api\/v1$/i.test(deduped)) {
    return deduped.replace(/\/api\/v1$/i, '/api/v1');
  }
  if (/\/api$/i.test(deduped)) {
    return deduped.replace(/\/api$/i, '/api/v1');
  }
  if (/^\/v1$/i.test(deduped)) {
    return '/api/v1';
  }
  if (/\/v1$/i.test(deduped)) {
    return deduped.replace(/\/v1$/i, '/api/v1');
  }
  return `${deduped}/api/v1`;
}

export const API_BASE_URL = normalizeApiBaseUrl(process.env.NEXT_PUBLIC_API_BASE_URL);

export function buildApiUrl(path: string, baseUrl: string = API_BASE_URL): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const cleanPath = normalizedPath
    .replace(/^\/api\/v1(?=\/|$)/i, '')
    .replace(/^\/v1(?=\/|$)/i, '');
  return `${baseUrl}${cleanPath || '/'}`;
}

const RAW_VIDEO_PATTERN = /\.(mp4|mov|mkv|avi|wmv)(\?|$|#)/i;

export class ProblemDetailsError extends Error {
  readonly status: number;
  readonly code: string;
  readonly title: string;
  readonly detail: string;
  readonly requestId?: string;
  readonly invalidParams: Array<{ name: string; reason: string }>;
  readonly fieldErrors: ProblemFieldError[];
  readonly retryAfterSeconds?: number;

  constructor(params: {
    status: number;
    code: string;
    title: string;
    detail: string;
    requestId?: string;
    invalidParams?: Array<{ name: string; reason: string }>;
    fieldErrors?: ProblemFieldError[];
    retryAfterSeconds?: number;
  }) {
    super(params.detail || params.title);
    this.name = 'ProblemDetailsError';
    this.status = params.status;
    this.code = params.code;
    this.title = params.title;
    this.detail = params.detail;
    this.requestId = params.requestId;
    this.invalidParams = params.invalidParams ?? [];
    this.fieldErrors = params.fieldErrors ?? [];
    this.retryAfterSeconds = params.retryAfterSeconds;
  }
}

export function isProblemDetailsError(value: unknown): value is ProblemDetailsError {
  return value instanceof ProblemDetailsError;
}

export function assertNoRawVideoUrl(url: string): void {
  if (RAW_VIDEO_PATTERN.test(url.trim())) {
    throw new ProblemDetailsError({
      status: 400,
      code: 'RAW_VIDEO_BLOCKED',
      title: 'Protected Stream Required',
      detail: 'Unencrypted or raw video file links are strictly prohibited.',
    });
  }
}

export function sanitizeReturnTo(candidate: string | null | undefined, fallback = '/ar/courses'): string {
  if (!candidate) return fallback;
  const trimmed = candidate.trim();
  // Only allow single-slash relative paths to eliminate open redirect risk.
  if (!/^\/(?!\/)[a-zA-Z0-9/_-]*(\?[a-zA-Z0-9=&_-]*)?$/.test(trimmed)) {
    return fallback;
  }
  return trimmed;
}

type SessionExpiredListener = () => void;
let sessionExpiredListener: SessionExpiredListener | null = null;
let refreshInFlight: Promise<boolean> | null = null;

export function setSessionExpiredListener(listener: SessionExpiredListener | null): void {
  sessionExpiredListener = listener;
}

async function performSingleFlightRefresh(): Promise<boolean> {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    try {
      const response = await fetch(buildApiUrl('/auth/refresh'), {
        method: 'POST',
        credentials: 'include',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-Requested-With': 'INFINOX-Academy-Web',
        },
        body: JSON.stringify({ clientMode: 'web' }),
      });
      return response.ok;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

function parseRetryAfterHeader(value: string | null): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds > 0) return Math.ceil(seconds);
  const dateMs = Date.parse(value);
  if (Number.isFinite(dateMs)) {
    const diff = Math.ceil((dateMs - Date.now()) / 1000);
    return diff > 0 ? diff : undefined;
  }
  return undefined;
}

async function buildProblemError(response: Response): Promise<ProblemDetailsError> {
  const retryAfterSeconds = parseRetryAfterHeader(response.headers.get('Retry-After'));
  try {
    const payload = (await response.json()) as ProblemDetailsPayload;
    return new ProblemDetailsError({
      status: payload.status ?? response.status,
      code: payload.code ?? (response.status === 429 ? 'RATE_LIMITED' : 'HTTP_ERROR'),
      title: payload.title ?? response.statusText ?? 'Request Error',
      detail:
        payload.detail ??
        (response.status === 429
          ? 'Too many requests. Please wait briefly before trying again.'
          : 'The request could not be completed.'),
      requestId: payload.requestId,
      invalidParams: payload.invalidParams ?? [],
      fieldErrors: payload.fieldErrors ?? [],
      retryAfterSeconds,
    });
  } catch {
    return new ProblemDetailsError({
      status: response.status,
      code: response.status === 429 ? 'RATE_LIMITED' : 'HTTP_ERROR',
      title: response.statusText || 'Request Error',
      detail:
        response.status === 429
          ? 'Too many requests. Please wait briefly before trying again.'
          : 'Unable to parse server error response.',
      retryAfterSeconds,
    });
  }
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  skipAuthRefresh?: boolean;
  timeoutMs?: number;
  keepalive?: boolean;
  signal?: AbortSignal;
}

const SKIP_REFRESH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/verify-email',
  '/auth/2fa/verify',
  '/fxbo/sso/initiate',
  '/fxbo/sso/callback',
];

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const method = options.method ?? 'GET';
  const timeoutMs = options.timeoutMs ?? 12000;

  const execute = async (allowRetry: boolean): Promise<T> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const onExternalAbort = () => controller.abort();
    options.signal?.addEventListener('abort', onExternalAbort, { once: true });

    try {
      const hasBody = options.body !== undefined && options.body !== null;
      const response = await fetch(buildApiUrl(normalizedPath), {
        method,
        credentials: 'include',
        keepalive: options.keepalive,
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'X-Requested-With': 'INFINOX-Academy-Web',
          ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
          ...(options.headers ?? {}),
        },
        body: hasBody ? JSON.stringify(options.body) : undefined,
      });

      const isRefreshSkipped =
        options.skipAuthRefresh ||
        SKIP_REFRESH_PATHS.some((prefix) => normalizedPath.startsWith(prefix));

      if (response.status === 401 && allowRetry && !isRefreshSkipped) {
        const refreshed = await performSingleFlightRefresh();
        if (refreshed) {
          return execute(false);
        }
        sessionExpiredListener?.();
        throw await buildProblemError(response);
      }

      if (!response.ok) {
        throw await buildProblemError(response);
      }

      if (response.status === 204) {
        return undefined as T;
      }

      const contentType = response.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        return undefined as T;
      }

      return (await response.json()) as T;
    } catch (err) {
      if (err instanceof ProblemDetailsError) {
        throw err;
      }
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new ProblemDetailsError({
          status: 408,
          code: 'REQUEST_TIMEOUT',
          title: 'Request Timeout',
          detail: 'The server took too long to respond. Please retry.',
        });
      }
      throw new ProblemDetailsError({
        status: 0,
        code: 'NETWORK_ERROR',
        title: 'Connection Error',
        detail: 'Unable to reach the INFINOX Academy server. Check your network connection.',
      });
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onExternalAbort);
    }
  };

  return execute(true);
}
