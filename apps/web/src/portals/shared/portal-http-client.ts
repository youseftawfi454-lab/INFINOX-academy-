import {
  API_BASE_URL,
  assertNoRawVideoUrl,
  buildApiUrl,
  isProblemDetailsError,
  ProblemDetailsError,
  sanitizeReturnTo,
} from '@/lib/api/http-client';
import type { ProblemDetailsPayload } from '@/lib/api/types';

export type PortalType = 'ADMINISTRATION' | 'INSTRUCTORS' | 'CLIENTS';
export type PortalSlug = 'administration' | 'instructors' | 'clients';

export interface PortalMetadata {
  portalType: PortalType;
  slug: PortalSlug;
  accessCookieName: string;
  refreshCookieName: string;
  authPrefix: string;
  defaultHomePath: (locale: 'ar' | 'en') => string;
  loginPath: (locale: 'ar' | 'en') => string;
}

export const PORTAL_CONFIG: Record<PortalType, PortalMetadata> = {
  ADMINISTRATION: {
    portalType: 'ADMINISTRATION',
    slug: 'administration',
    accessCookieName: 'infx_admin_at',
    refreshCookieName: 'infx_admin_rt',
    authPrefix: '/auth/portals/administration',
    defaultHomePath: (locale) => `/${locale}/administration`,
    loginPath: (locale) => `/${locale}/administration/login`,
  },
  INSTRUCTORS: {
    portalType: 'INSTRUCTORS',
    slug: 'instructors',
    accessCookieName: 'infx_instructor_at',
    refreshCookieName: 'infx_instructor_rt',
    authPrefix: '/auth/portals/instructors',
    defaultHomePath: (locale) => `/${locale}/instructors`,
    loginPath: (locale) => `/${locale}/instructors/login`,
  },
  CLIENTS: {
    portalType: 'CLIENTS',
    slug: 'clients',
    accessCookieName: 'infx_client_at',
    refreshCookieName: 'infx_client_rt',
    authPrefix: '/auth/portals/clients',
    defaultHomePath: (locale) => `/${locale}/clients`,
    loginPath: (locale) => `/${locale}/clients/login`,
  },
};

export interface PortalRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  skipAuthRefresh?: boolean;
  timeoutMs?: number;
  keepalive?: boolean;
  signal?: AbortSignal;
}

type SessionExpiredListener = () => void;

const refreshInFlightByPortal = new Map<PortalType, Promise<boolean> | null>();
const expiredListenerByPortal = new Map<PortalType, SessionExpiredListener | null>();

export function setPortalSessionExpiredListener(
  portalType: PortalType,
  listener: SessionExpiredListener | null,
): void {
  expiredListenerByPortal.set(portalType, listener);
}

export function sanitizePortalReturnTo(
  candidate: string | null | undefined,
  portalSlug: PortalSlug,
  fallback: string,
): string {
  const safePath = sanitizeReturnTo(candidate, fallback);
  const crossPortalPrefix = /^\/(ar|en)\/(administration|instructors|clients)(\/|$)/;
  const match = safePath.match(crossPortalPrefix);
  if (match && match[2] !== portalSlug) {
    return fallback;
  }
  return safePath;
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

async function parseProblemResponse(response: Response): Promise<ProblemDetailsError> {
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

async function performPortalSingleFlightRefresh(portalType: PortalType): Promise<boolean> {
  const active = refreshInFlightByPortal.get(portalType);
  if (active) {
    return active;
  }

  const meta = PORTAL_CONFIG[portalType];
  const promise = (async () => {
    try {
      const response = await fetch(buildApiUrl(`${meta.authPrefix}/refresh`), {
        method: 'POST',
        credentials: 'include',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-Requested-With': 'INFINOX-Academy-Web',
          'X-Portal-Type': portalType,
        },
        body: JSON.stringify({ clientMode: 'web' }),
      });
      return response.ok;
    } catch {
      return false;
    } finally {
      refreshInFlightByPortal.set(portalType, null);
    }
  })();

  refreshInFlightByPortal.set(portalType, promise);
  return promise;
}

const SKIP_PORTAL_REFRESH_SUFFIXES = [
  '/login',
  '/register',
  '/refresh',
  '/logout',
  '/2fa/verify',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/fxbo/sso/initiate',
  '/fxbo/sso/callback',
];

export interface PortalHttpClient {
  portalType: PortalType;
  meta: PortalMetadata;
  request: <T>(path: string, options?: PortalRequestOptions) => Promise<T>;
  downloadText: (path: string, acceptHeader?: string) => Promise<string>;
}

export function createPortalHttpClient(portalType: PortalType): PortalHttpClient {
  const meta = PORTAL_CONFIG[portalType];

  const request = async <T>(path: string, options: PortalRequestOptions = {}): Promise<T> => {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    const method = options.method ?? 'GET';
    const timeoutMs = options.timeoutMs ?? 15000;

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
            'X-Portal-Type': portalType,
            ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
            ...(options.headers ?? {}),
          },
          body: hasBody ? JSON.stringify(options.body) : undefined,
        });

        const isRefreshSkipped =
          options.skipAuthRefresh ||
          SKIP_PORTAL_REFRESH_SUFFIXES.some((suffix) => normalizedPath.includes(suffix));

        if (response.status === 401 && allowRetry && !isRefreshSkipped) {
          const refreshed = await performPortalSingleFlightRefresh(portalType);
          if (refreshed) {
            return execute(false);
          }
          const listener = expiredListenerByPortal.get(portalType);
          listener?.();
          throw await parseProblemResponse(response);
        }

        if (!response.ok) {
          throw await parseProblemResponse(response);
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
            detail: 'The portal server took too long to respond. Please retry.',
          });
        }
        throw new ProblemDetailsError({
          status: 0,
          code: 'NETWORK_ERROR',
          title: 'Connection Error',
          detail: 'Unable to reach the INFINOX Academy portal service. Verify connectivity.',
        });
      } finally {
        clearTimeout(timer);
        options.signal?.removeEventListener('abort', onExternalAbort);
      }
    };

    return execute(true);
  };

  const downloadText = async (path: string, acceptHeader = 'text/csv, application/json'): Promise<string> => {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    const executeDownload = async (allowRetry: boolean): Promise<string> => {
      const response = await fetch(buildApiUrl(normalizedPath), {
        method: 'GET',
        credentials: 'include',
        headers: {
          Accept: acceptHeader,
          'X-Requested-With': 'INFINOX-Academy-Web',
          'X-Portal-Type': portalType,
        },
      });
      if (response.status === 401 && allowRetry) {
        const refreshed = await performPortalSingleFlightRefresh(portalType);
        if (refreshed) {
          return executeDownload(false);
        }
        const listener = expiredListenerByPortal.get(portalType);
        listener?.();
        throw await parseProblemResponse(response);
      }
      if (!response.ok) {
        throw await parseProblemResponse(response);
      }
      return response.text();
    };
    return executeDownload(true);
  };

  return {
    portalType,
    meta,
    request,
    downloadText,
  };
}

export { assertNoRawVideoUrl, isProblemDetailsError, ProblemDetailsError };
