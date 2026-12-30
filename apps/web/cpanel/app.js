'use strict';

const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const path = require('node:path');

function loadEnvFileSafely(envPath) {
  if (!fs.existsSync(envPath)) {
    return;
  }
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }
    const normalized = line.startsWith('export ') ? line.slice(7).trim() : line;
    const eqIndex = normalized.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }
    const key = normalized.slice(0, eqIndex).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      continue;
    }
    if (process.env[key] !== undefined && process.env[key] !== '') {
      continue;
    }
    let value = normalized.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

function extractPathname(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl) {
    return '/';
  }
  const queryIndex = rawUrl.indexOf('?');
  const pathOnly = queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex);
  const hashIndex = pathOnly.indexOf('#');
  return hashIndex === -1 ? pathOnly : pathOnly.slice(0, hashIndex);
}

/**
 * Proxy /api and /api/* directly to the local NestJS API upstream, bypassing
 * Next.js locale middleware and 404 routing completely.
 *
 * Next.js's own internal public catalog fallback BFF routes live at /api/public/*
 * (books, courses, live-sessions, verify/[code]) and are kept inside Next.js so
 * those pages continue to work seamlessly.
 */
function shouldProxyToApi(rawUrl) {
  const pathname = extractPathname(rawUrl);
  if (pathname === '/api/public' || pathname.startsWith('/api/public/')) {
    return false;
  }
  return pathname === '/api' || pathname.startsWith('/api/');
}

function normalizeApiProxyPath(rawUrl) {
  const safeUrl =
    typeof rawUrl === 'string' && rawUrl.startsWith('/') ? rawUrl : `/${rawUrl || ''}`;
  const queryIndex = safeUrl.indexOf('?');
  const hashIndex = safeUrl.indexOf('#');
  let splitIndex = -1;
  if (queryIndex !== -1 && hashIndex !== -1) {
    splitIndex = Math.min(queryIndex, hashIndex);
  } else {
    splitIndex = queryIndex !== -1 ? queryIndex : hashIndex;
  }

  const pathname = splitIndex === -1 ? safeUrl : safeUrl.slice(0, splitIndex);
  const suffix = splitIndex === -1 ? '' : safeUrl.slice(splitIndex);

  if (pathname === '/api/public' || pathname.startsWith('/api/public/')) {
    return `${pathname}${suffix}`;
  }

  if (pathname === '/api/v1/v1' || pathname.startsWith('/api/v1/v1/')) {
    return `/api/v1${pathname.slice('/api/v1/v1'.length)}${suffix}`;
  }

  if (pathname === '/api/v1' || pathname.startsWith('/api/v1/')) {
    return `${pathname}${suffix}`;
  }

  if (pathname === '/api' || pathname === '/api/') {
    return `/api/v1${suffix}`;
  }

  if (pathname.startsWith('/api/')) {
    return `/api/v1/${pathname.slice('/api/'.length)}${suffix}`;
  }

  return `${pathname}${suffix}`;
}

function buildUpstreamUrl(upstreamBase) {
  const parsed = new URL(upstreamBase);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('API_INTERNAL_URL must use http:// or https://');
  }
  return parsed;
}

function copyFilteredHeaders(sourceHeaders, connectionHeaderValue) {
  const dynamicHopByHop = new Set(HOP_BY_HOP_HEADERS);
  if (typeof connectionHeaderValue === 'string') {
    for (const token of connectionHeaderValue.split(',')) {
      const normalized = token.trim().toLowerCase();
      if (normalized) {
        dynamicHopByHop.add(normalized);
      }
    }
  }

  const out = {};
  for (const [key, value] of Object.entries(sourceHeaders || {})) {
    const lower = key.toLowerCase();
    if (value === undefined || dynamicHopByHop.has(lower)) {
      continue;
    }
    out[key] = value;
  }
  return out;
}

function sendProxyBadGateway(res, statusCode, code, message) {
  if (res.headersSent) {
    if (!res.writableEnded) {
      res.end();
    }
    return;
  }
  const body = JSON.stringify({
    status: statusCode,
    code,
    title: statusCode === 504 ? 'Gateway Timeout' : 'Bad Gateway',
    detail: message,
  });
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store, no-cache, must-revalidate, private',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function createApiProxyHandler(upstreamBase) {
  const upstream = buildUpstreamUrl(upstreamBase);
  const transport = upstream.protocol === 'https:' ? https : http;
  const upstreamPort = upstream.port
    ? Number(upstream.port)
    : upstream.protocol === 'https:'
      ? 443
      : 80;
  const basePath =
    upstream.pathname && upstream.pathname !== '/'
      ? upstream.pathname.replace(/\/+$/, '').replace(/\/api(\/v1)?$/i, '')
      : '';
  const timeoutMs = Math.max(
    5_000,
    Math.min(600_000, Number(process.env.API_PROXY_TIMEOUT_MS || 60_000) || 60_000),
  );
  const uploadTimeoutMs = Math.max(timeoutMs, 300_000);

  return function proxyRequestToApi(req, res) {
    const rawUrl =
      typeof req.url === 'string' && req.url.startsWith('/') ? req.url : `/${req.url || ''}`;
    const normalizedUrl = normalizeApiProxyPath(rawUrl);
    const targetPath = `${basePath}${normalizedUrl}`;
    const isVideoUploadRoute = /\/video-assets\/upload\/?(\?|$)/i.test(normalizedUrl);
    const effectiveTimeoutMs = isVideoUploadRoute ? uploadTimeoutMs : timeoutMs;
    if (isVideoUploadRoute) {
      if (typeof req.setTimeout === 'function') req.setTimeout(uploadTimeoutMs);
      if (typeof res.setTimeout === 'function') res.setTimeout(uploadTimeoutMs);
    }

    const forwardHeaders = copyFilteredHeaders(req.headers, req.headers.connection);

    // Preserve incoming Host, X-Forwarded-Host, X-Forwarded-Proto, and chain X-Forwarded-For accurately.
    const incomingHost = req.headers.host;
    if (incomingHost) {
      forwardHeaders.host = incomingHost;
      if (!forwardHeaders['x-forwarded-host']) {
        forwardHeaders['x-forwarded-host'] = incomingHost;
      }
    }

    const incomingProto = req.headers['x-forwarded-proto'];
    if (!incomingProto) {
      forwardHeaders['x-forwarded-proto'] = req.socket && req.socket.encrypted ? 'https' : 'http';
    }

    const remoteAddr = req.socket && req.socket.remoteAddress ? req.socket.remoteAddress : '';
    if (remoteAddr) {
      const existingXff = req.headers['x-forwarded-for'];
      forwardHeaders['x-forwarded-for'] = existingXff
        ? `${existingXff}, ${remoteAddr}`
        : remoteAddr;
    }

    let upstreamReq;
    let upstreamRes;

    const cleanupUpstream = () => {
      if (upstreamRes && !upstreamRes.destroyed) {
        upstreamRes.destroy();
      }
      if (upstreamReq && !upstreamReq.destroyed) {
        upstreamReq.destroy();
      }
    };

    upstreamReq = transport.request(
      {
        protocol: upstream.protocol,
        hostname: upstream.hostname,
        port: upstreamPort,
        method: req.method,
        path: targetPath,
        headers: forwardHeaders,
        timeout: effectiveTimeoutMs,
      },
      (response) => {
        upstreamRes = response;
        const responseHeaders = copyFilteredHeaders(
          response.headers,
          response.headers.connection,
        );

        // Preserve multiple Set-Cookie headers verbatim.
        if (Array.isArray(response.headers['set-cookie'])) {
          responseHeaders['set-cookie'] = response.headers['set-cookie'];
        }

        // Disable buffering hints for reverse proxies handling HLS manifests/keys/segments.
        if (shouldProxyToApi(rawUrl) && extractPathname(rawUrl).includes('/video-stream/')) {
          responseHeaders['X-Accel-Buffering'] = 'no';
        }

        res.writeHead(response.statusCode || 502, responseHeaders);

        response.on('error', () => {
          cleanupUpstream();
          if (!res.writableEnded) {
            res.end();
          }
        });

        response.pipe(res);
      },
    );

    upstreamReq.on('timeout', () => {
      cleanupUpstream();
      sendProxyBadGateway(
        res,
        504,
        'API_UPSTREAM_TIMEOUT',
        'Upstream API service timed out while handling the request.',
      );
    });

    upstreamReq.on('error', () => {
      cleanupUpstream();
      sendProxyBadGateway(
        res,
        502,
        'API_UPSTREAM_UNAVAILABLE',
        'API service is temporarily unavailable. Please try again shortly.',
      );
    });

    req.on('aborted', cleanupUpstream);
    res.on('close', () => {
      if (!res.writableEnded) {
        cleanupUpstream();
      }
    });

    // Stream request body directly with zero buffering.
    req.pipe(upstreamReq);
  };
}

function wrapRequestListener(nextHandler, proxyHandler) {
  return function wrappedListener(req, res) {
    if (shouldProxyToApi(req.url || '/')) {
      proxyHandler(req, res);
      return;
    }
    return nextHandler(req, res);
  };
}

function installApiProxy(upstreamBase) {
  const proxyHandler = createApiProxyHandler(upstreamBase);
  const originalCreateServer = http.createServer;

  http.createServer = function patchedCreateServer(...args) {
    const listenerIndex =
      typeof args[0] === 'function' ? 0 : typeof args[1] === 'function' ? 1 : -1;
    if (listenerIndex !== -1) {
      args[listenerIndex] = wrapRequestListener(args[listenerIndex], proxyHandler);
    }
    return originalCreateServer.apply(this, args);
  };

  return () => {
    http.createServer = originalCreateServer;
  };
}

if (
  require.main === module ||
  process.env.PASSENGER_APP_ENV ||
  process.env.IN_CPANEL_WEB_ENTRY !== '0'
) {
  // Only auto-boot Next.js when invoked as entrypoint (Passenger or node app.js).
  // Tests can set IN_CPANEL_WEB_ENTRY=0 before requiring helper exports.
  loadEnvFileSafely(path.join(__dirname, '.env'));

  if (!process.env.NODE_ENV) {
    process.env.NODE_ENV = 'production';
  }
  if (!process.env.HOSTNAME) {
    process.env.HOSTNAME = '0.0.0.0';
  }

  const apiInternalUrl = (process.env.API_INTERNAL_URL || 'http://127.0.0.1:4000').trim();
  installApiProxy(apiInternalUrl);

  const candidates = [
    path.join(__dirname, 'standalone', 'apps', 'web', 'server.js'),
    path.join(__dirname, 'standalone', 'server.js'),
  ];

  const serverPath = candidates.find((candidate) => fs.existsSync(candidate));
  if (!serverPath) {
    console.error(
      '[cpanel:web] Missing Next.js standalone server.js. Expected one of:',
      candidates.join(', '),
    );
    process.exit(1);
  }

  process.chdir(path.dirname(serverPath));
  require(serverPath);
}

module.exports = {
  shouldProxyToApi,
  normalizeApiProxyPath,
  createApiProxyHandler,
  wrapRequestListener,
  installApiProxy,
};
