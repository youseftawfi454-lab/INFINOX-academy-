import { NextResponse, type NextRequest } from 'next/server';

const SUPPORTED_LOCALES = new Set(['ar', 'en']);

type PortalSlug = 'administration' | 'instructors' | 'clients';

const PORTAL_ACCESS_COOKIES: Record<
  PortalSlug,
  { accessCookie: string; sessionHintCookie: string; loginPath: (locale: string) => string }
> = {
  administration: {
    accessCookie: 'infx_admin_at',
    sessionHintCookie: 'infx_admin_session',
    loginPath: (locale) => `/${locale}/administration/login`,
  },
  instructors: {
    accessCookie: 'infx_instructor_at',
    sessionHintCookie: 'infx_instructor_session',
    loginPath: (locale) => `/${locale}/instructors/login`,
  },
  clients: {
    accessCookie: 'infx_client_at',
    sessionHintCookie: 'infx_client_session',
    loginPath: (locale) => `/${locale}/clients/login`,
  },
};

const PORTAL_ROUTE_PATTERN = /^\/(ar|en)\/(administration|instructors|clients)(\/.*)?$/;
const PUBLIC_PORTAL_ENTRY: Record<PortalSlug, RegExp> = {
  administration: /^\/(ar|en)\/administration\/login\/?$/,
  instructors: /^\/(ar|en)\/instructors\/login\/?$/,
  clients: /^\/(ar|en)\/clients\/(login|register|forgot-password|reset-password|verify-email|auth\/fxbo\/callback)\/?$/,
};

const LEGACY_LOCALE_AUTH_PATTERN = /^\/(ar|en)\/(login|register)\/?$/;
const LEGACY_ROOT_AUTH_PATTERN = /^\/(login|register)\/?$/;
const LEGACY_ADMIN_PATTERN = /^\/(?:(ar|en)\/)?admin(\/.*)?$/;
const INSTRUCTOR_ALIAS_PATTERN = /^\/(?:(ar|en)\/)?instructor(\/.*)?$/;
const ROOT_INSTRUCTORS_ALIAS_PATTERN = /^\/instructors(\/.*)?$/;
const STUDENTS_ALIAS_PATTERN = /^\/(?:(ar|en)\/)?students(\/.*)?$/;
const LEGACY_DASHBOARD_ADMIN_PATTERN = /^\/(?:(ar|en)\/)?dashboard\/admin(\/.*)?$/;
const LEGACY_DASHBOARD_INSTRUCTOR_PATTERN = /^\/(?:(ar|en)\/)?dashboard\/instructor(\/.*)?$/;
const LEGACY_DASHBOARD_STUDENT_PATTERN = /^\/(?:(ar|en)\/)?dashboard\/student(\/.*)?$/;
const LEGACY_DASHBOARD_ROOT_PATTERN = /^\/(?:(ar|en)\/)?dashboard\/?$/;

function resolveLocale(raw: string | undefined, request: NextRequest): string {
  if (raw && SUPPORTED_LOCALES.has(raw)) return raw;
  const cookieLocale = request.cookies.get('infinox_locale')?.value;
  if (cookieLocale && SUPPORTED_LOCALES.has(cookieLocale)) return cookieLocale;
  const acceptLang = request.headers.get('accept-language') ?? '';
  if (/^en\b/i.test(acceptLang)) return 'en';
  return 'ar';
}

function sanitizeNextParam(candidate: string, fallback: string): string {
  const trimmed = candidate.trim();
  if (!/^\/(?!\/)[a-zA-Z0-9/_-]*(\?[a-zA-Z0-9=&_-]*)?$/.test(trimmed)) {
    return fallback;
  }
  return trimmed;
}

function sanitizeForwardedHost(rawHost: string | null): string | null {
  if (!rawHost) return null;
  const firstHop = rawHost.split(',')[0]?.trim().toLowerCase() ?? '';
  if (!firstHop || firstHop.length > 253) return null;
  // Reject userinfo, paths, schemes, wildcards, empty labels, or leading/trailing dots/hyphens
  if (/[\\/@\s?%#]/.test(firstHop)) return null;
  const match = firstHop.match(/^([a-z0-9-]+(?:\.[a-z0-9-]+)*)(?::([0-9]{1,5}))?$/);
  if (!match) return null;
  const hostname = match[1];
  const portRaw = match[2];
  if (hostname.startsWith('-') || hostname.endsWith('-')) return null;
  if (hostname.split('.').some((label) => !label || label.startsWith('-') || label.endsWith('-'))) {
    return null;
  }
  if (portRaw !== undefined) {
    const portNum = Number(portRaw);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) return null;
  }
  return firstHop;
}

function sanitizeForwardedProto(rawProto: string | null, fallbackProtocol: string): 'http' | 'https' {
  if (rawProto) {
    const firstProto = rawProto.split(',')[0]?.trim().toLowerCase() ?? '';
    if (firstProto === 'https' || firstProto === 'http') {
      return firstProto;
    }
  }
  return fallbackProtocol === 'https:' ? 'https' : 'http';
}

function parseAllowedSiteUrl(): URL | null {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed;
    }
  } catch {
    // Ignore malformed NEXT_PUBLIC_SITE_URL and fall back to request.url origin.
  }
  return null;
}

function buildRedirectUrl(
  request: NextRequest,
  targetPath: string,
  extraParams?: Record<string, string>,
): URL {
  const allowedSiteUrl = parseAllowedSiteUrl();
  const allowedHosts = new Set<string>();
  if (allowedSiteUrl) {
    allowedHosts.add(allowedSiteUrl.host.toLowerCase());
  }

  const forwardedHost = sanitizeForwardedHost(request.headers.get('x-forwarded-host'));
  const forwardedProto = sanitizeForwardedProto(
    request.headers.get('x-forwarded-proto'),
    allowedSiteUrl?.protocol ?? request.nextUrl.protocol,
  );

  let baseOrigin = '';
  if (forwardedHost && allowedHosts.has(forwardedHost)) {
    baseOrigin = `${forwardedProto}://${forwardedHost}`;
  } else if (allowedSiteUrl) {
    baseOrigin = allowedSiteUrl.origin;
  }

  const url = baseOrigin ? new URL(targetPath, baseOrigin) : new URL(targetPath, request.url);
  if (extraParams) {
    for (const [key, value] of Object.entries(extraParams)) {
      url.searchParams.set(key, value);
    }
  } else if (request.nextUrl.search && !url.search) {
    url.search = request.nextUrl.search;
  }
  return url;
}

function buildRedirect(
  request: NextRequest,
  targetPath: string,
  extraParams?: Record<string, string>,
): NextResponse {
  return NextResponse.redirect(buildRedirectUrl(request, targetPath, extraParams));
}

function hasPortalSessionCookie(request: NextRequest, portal: PortalSlug): boolean {
  const portalCookies = PORTAL_ACCESS_COOKIES[portal];
  return Boolean(
    request.cookies.get(portalCookies.accessCookie)?.value ||
      request.cookies.get(portalCookies.sessionHintCookie)?.value,
  );
}

function redirectToPortalOrLogin(
  request: NextRequest,
  locale: string,
  portal: PortalSlug,
  rest: string,
): NextResponse {
  const normalizedRest = rest === '/' ? '' : rest;
  if (normalizedRest === '/login' || normalizedRest === '/login/') {
    return buildRedirect(request, `/${locale}/${portal}/login`);
  }
  if (portal === 'clients' && (normalizedRest === '/register' || normalizedRest === '/register/')) {
    return buildRedirect(request, `/${locale}/clients/register`);
  }
  const target = `/${locale}/${portal}${normalizedRest}`;
  if (hasPortalSessionCookie(request, portal)) {
    return buildRedirect(request, target);
  }
  const nextParams: Record<string, string> | undefined = normalizedRest
    ? { next: sanitizeNextParam(`${target}${request.nextUrl.search}`, `/${locale}/${portal}`) }
    : undefined;
  return buildRedirect(request, `/${locale}/${portal}/login`, nextParams);
}

/**
 * Layer 1 portal-isolated routing guard:
 * - Reads ONLY Access Token cookies (`infx_admin_at`, `infx_instructor_at`, `infx_client_at` on Path=/)
 *   since Refresh Token cookies (`*_rt`) are scoped strictly to `/api/v1/auth/portals/{portal}/refresh`.
 * - Preserves short-lived access expiry continuity via a non-secret same-origin UI continuity marker
 *   (`infx_*_session`) so portal AuthContext can complete Silent Refresh via `*_rt` without kicking users out prematurely.
 * - Redirects truly unauthenticated requests to the isolated portal login with safe same-origin `?next=` while preserving `locale`.
 */
export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (pathname === '/') {
    const locale = resolveLocale(undefined, request);
    return buildRedirect(request, `/${locale}`);
  }

  const shortPublicMatch = pathname.match(/^\/(levels|courses|library|live-sessions|verify)(\/.*)?$/);
  if (shortPublicMatch) {
    const section = shortPublicMatch[1];
    const rest = shortPublicMatch[2] ?? '';
    const locale = resolveLocale(undefined, request);
    return buildRedirect(request, `/${locale}/${section}${rest}`);
  }

  if (/^\/(ar|en)\/instructors\/register\/?$/.test(pathname)) {
    const locale = resolveLocale(pathname.split('/')[1], request);
    return buildRedirect(request, `/${locale}/instructors/login`);
  }

  if (/^\/instructors\/register\/?$/.test(pathname)) {
    const locale = resolveLocale(undefined, request);
    return buildRedirect(request, `/${locale}/instructors/login`);
  }

  const legacyLocaleAuthMatch = pathname.match(LEGACY_LOCALE_AUTH_PATTERN);
  if (legacyLocaleAuthMatch) {
    const locale = resolveLocale(legacyLocaleAuthMatch[1], request);
    const kind = legacyLocaleAuthMatch[2];
    return buildRedirect(request, `/${locale}/clients/${kind}`);
  }

  const legacyRootAuthMatch = pathname.match(LEGACY_ROOT_AUTH_PATTERN);
  if (legacyRootAuthMatch) {
    const locale = resolveLocale(undefined, request);
    const kind = legacyRootAuthMatch[1];
    return buildRedirect(request, `/${locale}/clients/${kind}`);
  }

  const legacyAdminMatch = pathname.match(LEGACY_ADMIN_PATTERN);
  if (legacyAdminMatch) {
    const locale = resolveLocale(legacyAdminMatch[1], request);
    const rest = legacyAdminMatch[2] ?? '';
    return redirectToPortalOrLogin(request, locale, 'administration', rest);
  }

  const instructorAliasMatch = pathname.match(INSTRUCTOR_ALIAS_PATTERN);
  if (instructorAliasMatch) {
    const locale = resolveLocale(instructorAliasMatch[1], request);
    const rest = instructorAliasMatch[2] ?? '';
    return redirectToPortalOrLogin(request, locale, 'instructors', rest);
  }

  const rootInstructorsMatch = pathname.match(ROOT_INSTRUCTORS_ALIAS_PATTERN);
  if (rootInstructorsMatch) {
    const locale = resolveLocale(undefined, request);
    const rest = rootInstructorsMatch[1] ?? '';
    return redirectToPortalOrLogin(request, locale, 'instructors', rest);
  }

  const studentsAliasMatch = pathname.match(STUDENTS_ALIAS_PATTERN);
  if (studentsAliasMatch) {
    const locale = resolveLocale(studentsAliasMatch[1], request);
    const rest = studentsAliasMatch[2] ?? '';
    return redirectToPortalOrLogin(request, locale, 'clients', rest);
  }

  const legacyDashAdminMatch = pathname.match(LEGACY_DASHBOARD_ADMIN_PATTERN);
  if (legacyDashAdminMatch) {
    const locale = resolveLocale(legacyDashAdminMatch[1], request);
    const rest = legacyDashAdminMatch[2] ?? '';
    return redirectToPortalOrLogin(request, locale, 'administration', rest);
  }

  const legacyDashInstructorMatch = pathname.match(LEGACY_DASHBOARD_INSTRUCTOR_PATTERN);
  if (legacyDashInstructorMatch) {
    const locale = resolveLocale(legacyDashInstructorMatch[1], request);
    const rest = legacyDashInstructorMatch[2] ?? '';
    return redirectToPortalOrLogin(request, locale, 'instructors', rest);
  }

  const legacyDashStudentMatch = pathname.match(LEGACY_DASHBOARD_STUDENT_PATTERN);
  if (legacyDashStudentMatch) {
    const locale = resolveLocale(legacyDashStudentMatch[1], request);
    const rest = legacyDashStudentMatch[2] ?? '';
    return redirectToPortalOrLogin(request, locale, 'clients', rest);
  }

  const legacyDashRootMatch = pathname.match(LEGACY_DASHBOARD_ROOT_PATTERN);
  if (legacyDashRootMatch) {
    const locale = resolveLocale(legacyDashRootMatch[1], request);
    return redirectToPortalOrLogin(request, locale, 'clients', '');
  }

  const portalMatch = pathname.match(PORTAL_ROUTE_PATTERN);
  if (!portalMatch) {
    return NextResponse.next();
  }

  const locale = resolveLocale(portalMatch[1], request);
  const portal = portalMatch[2] as PortalSlug;

  if (PUBLIC_PORTAL_ENTRY[portal].test(pathname)) {
    const res = NextResponse.next();
    res.headers.set('X-Frame-Options', 'DENY');
    return res;
  }

  const portalCookies = PORTAL_ACCESS_COOKIES[portal];
  const hasAccessCookie = Boolean(request.cookies.get(portalCookies.accessCookie)?.value);
  const hasSessionContinuityMarker = Boolean(
    request.cookies.get(portalCookies.sessionHintCookie)?.value,
  );

  // Only bypass edge redirect when infx_*_at exists OR non-secret session continuity allows AuthContext silent refresh via *_rt.
  if (!hasAccessCookie && !hasSessionContinuityMarker) {
    const safeNext = sanitizeNextParam(`${pathname}${search}`, `/${locale}/${portal}`);
    return buildRedirect(request, portalCookies.loginPath(locale), { next: safeNext });
  }

  const response = NextResponse.next();
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Cache-Control', 'no-store, private');
  return response;
}

export const config = {
  matcher: [
    '/',
    '/levels',
    '/levels/:path*',
    '/courses',
    '/courses/:path*',
    '/library',
    '/library/:path*',
    '/live-sessions',
    '/live-sessions/:path*',
    '/verify',
    '/verify/:path*',
    '/(ar|en)/levels',
    '/(ar|en)/levels/:path*',
    '/(ar|en)/courses',
    '/(ar|en)/courses/:path*',
    '/(ar|en)/library',
    '/(ar|en)/library/:path*',
    '/(ar|en)/live-sessions',
    '/(ar|en)/live-sessions/:path*',
    '/(ar|en)/verify',
    '/(ar|en)/verify/:path*',
    '/(ar|en)/administration/:path*',
    '/(ar|en)/instructors/:path*',
    '/(ar|en)/clients/:path*',
    '/(ar|en)/instructor/:path*',
    '/(ar|en)/instructor',
    '/(ar|en)/students/:path*',
    '/(ar|en)/students',
    '/instructor/:path*',
    '/instructor',
    '/instructors/:path*',
    '/instructors',
    '/students/:path*',
    '/students',
    '/(ar|en)/admin/:path*',
    '/(ar|en)/admin',
    '/(ar|en)/dashboard/:path*',
    '/(ar|en)/dashboard',
    '/(ar|en)/login',
    '/(ar|en)/register',
    '/admin/:path*',
    '/admin',
    '/dashboard/:path*',
    '/dashboard',
    '/login',
    '/register',
  ],
};
