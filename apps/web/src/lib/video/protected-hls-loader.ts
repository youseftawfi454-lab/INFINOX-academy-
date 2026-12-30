import type {
  HlsConfig,
  Loader,
  LoaderCallbacks,
  LoaderConfiguration,
  LoaderContext,
  LoaderStats,
  RetryConfig,
} from 'hls.js';
import {
  computeStreamProof,
  extractStreamResourceFromUrl,
  unwrapStreamEnvelope,
} from './stream-envelope';

export interface ProtectedStreamCredentialsProvider {
  getSessionId: () => string;
  getLicenseToken: () => string;
  getMaskKeyBytes: () => Uint8Array | null;
}

class HttpStreamError extends Error {
  readonly code: number;
  readonly networkResponse: Response | null;

  constructor(code: number, message: string, networkResponse: Response | null = null) {
    super(message);
    this.code = code;
    this.networkResponse = networkResponse;
  }
}

function createInitialStats(): LoaderStats {
  return {
    aborted: false,
    loaded: 0,
    retry: 0,
    total: 0,
    chunkCount: 0,
    bwEstimate: 0,
    loading: { start: 0, first: 0, end: 0 },
    parsing: { start: 0, end: 0 },
    buffering: { start: 0, first: 0, end: 0 },
  };
}

function computeRetryDelayMs(retryConfig: RetryConfig, retryCount: number): number {
  const base = Math.max(100, retryConfig.retryDelayMs || 500);
  const maxDelay = Math.max(base, retryConfig.maxRetryDelayMs || 8000);
  const scaled =
    retryConfig.backoff === 'linear'
      ? base * (retryCount + 1)
      : base * Math.pow(2, retryCount);
  return Math.min(maxDelay, scaled);
}

/**
 * Custom hls.js loader (`hls.js` ^1.5.17) that routes all manifest, key, and segment
 * requests over hardened POST calls with `X-Stream-Session` + `X-Stream-Proof` headers
 * and unwraps the binary header + repeating 32-byte XOR mask strictly in RAM (`ArrayBuffer`).
 */
export function createProtectedHlsLoader(
  credentials: ProtectedStreamCredentialsProvider,
): { new (config: HlsConfig): Loader<LoaderContext> } {
  return class ProtectedHlsLoader implements Loader<LoaderContext> {
    context: LoaderContext | null = null;
    stats: LoaderStats = createInitialStats();

    private config: LoaderConfiguration | null = null;
    private callbacks: LoaderCallbacks<LoaderContext> | null = null;
    private abortController: AbortController | null = null;
    private response: Response | null = null;
    private requestTimeout: number | undefined;
    private retryTimeout: number | undefined;
    private destroyed = false;
    private loadedOnce = false;

    constructor(_hlsConfig: HlsConfig) {
      // Configuration passed per hls.js Loader constructor contract.
    }

    destroy(): void {
      this.destroyed = true;
      this.clearTimers();
      if (this.abortController) {
        this.stats.aborted = true;
        this.abortController.abort();
      }
      this.abortController = null;
      this.response = null;
      this.callbacks = null;
      this.context = null;
      this.config = null;
    }

    abort(): void {
      this.clearTimers();
      if (this.abortController && !this.stats.loading.end) {
        this.stats.aborted = true;
        this.abortController.abort();
      }
      if (this.context && this.callbacks?.onAbort) {
        this.callbacks.onAbort(this.stats, this.context, this.response);
      }
    }

    load(
      context: LoaderContext,
      config: LoaderConfiguration,
      callbacks: LoaderCallbacks<LoaderContext>,
    ): void {
      if (this.loadedOnce) {
        throw new Error('ProtectedHlsLoader instance can only be used once.');
      }
      this.loadedOnce = true;
      this.stats.loading.start = performance.now();
      this.context = context;
      this.config = config;
      this.callbacks = callbacks;
      this.loadAttempt();
    }

    getCacheAge(): number | null {
      return null;
    }

    getResponseHeader(name: string): string | null {
      return this.response ? this.response.headers.get(name) : null;
    }

    private clearTimers(): void {
      if (this.requestTimeout !== undefined) {
        window.clearTimeout(this.requestTimeout);
        this.requestTimeout = undefined;
      }
      if (this.retryTimeout !== undefined) {
        window.clearTimeout(this.retryTimeout);
        this.retryTimeout = undefined;
      }
    }

    private scheduleRetry(retryConfig: RetryConfig): void {
      const delayMs = computeRetryDelayMs(retryConfig, this.stats.retry);
      this.stats.retry += 1;
      if (this.abortController) {
        this.abortController.abort();
      }
      this.response = null;
      this.clearTimers();
      this.retryTimeout = window.setTimeout(() => {
        if (!this.destroyed && !this.stats.aborted) {
          this.loadAttempt();
        }
      }, delayMs);
    }

    private handleTimeout(): void {
      const config = this.config;
      const context = this.context;
      const callbacks = this.callbacks;
      if (!config || !context || !callbacks || this.destroyed) {
        return;
      }

      const timeoutRetry = config.loadPolicy.timeoutRetry;
      if (timeoutRetry && this.stats.retry < timeoutRetry.maxNumRetry) {
        this.scheduleRetry(timeoutRetry);
        return;
      }

      if (this.abortController) {
        this.stats.aborted = true;
        this.abortController.abort();
      }
      callbacks.onTimeout(this.stats, context, this.response);
    }

    private loadAttempt(): void {
      const context = this.context;
      const config = this.config;
      const callbacks = this.callbacks;
      if (!context || !config || !callbacks || this.destroyed) {
        return;
      }

      this.stats.loading.first = 0;
      this.stats.loaded = 0;
      this.stats.aborted = false;
      this.response = null;

      const resourceInfo = extractStreamResourceFromUrl(context.url);
      const maskKey = credentials.getMaskKeyBytes();
      const licenseToken = credentials.getLicenseToken();
      const sessionId = credentials.getSessionId();

      if (!resourceInfo || !maskKey || !licenseToken || !sessionId) {
        callbacks.onError(
          { code: 403, text: 'Protected stream session credentials unavailable' },
          context,
          null,
          this.stats,
        );
        return;
      }

      const streamProof = computeStreamProof({
        maskKey,
        sessionId,
        videoId: resourceInfo.videoId,
        resource: resourceInfo.resource,
      });

      const controller = new AbortController();
      this.abortController = controller;

      const { maxTimeToFirstByteMs, maxLoadTimeMs } = config.loadPolicy;
      const ttfbMs =
        Number.isFinite(maxTimeToFirstByteMs) && maxTimeToFirstByteMs > 0
          ? maxTimeToFirstByteMs
          : Number.isFinite(maxLoadTimeMs) && maxLoadTimeMs > 0
            ? maxLoadTimeMs
            : config.timeout || 20_000;
      const totalMs =
        Number.isFinite(maxLoadTimeMs) && maxLoadTimeMs > 0
          ? maxLoadTimeMs
          : config.timeout || 30_000;

      this.clearTimers();
      this.requestTimeout = window.setTimeout(() => {
        this.handleTimeout();
      }, ttfbMs);

      void fetch(context.url, {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        mode: 'cors',
        signal: controller.signal,
        headers: {
          'X-Stream-Session': licenseToken,
          'X-Stream-Proof': streamProof,
        },
      })
        .then(async (response) => {
          if (this.destroyed || this.stats.aborted) {
            return;
          }
          this.response = response;

          const firstByteAt = Math.max(performance.now(), this.stats.loading.start);
          this.stats.loading.first = firstByteAt;

          if (this.requestTimeout !== undefined) {
            window.clearTimeout(this.requestTimeout);
          }
          const remainingMs = Math.max(500, totalMs - (firstByteAt - this.stats.loading.start));
          this.requestTimeout = window.setTimeout(() => {
            this.handleTimeout();
          }, remainingMs);

          if (!response.ok) {
            throw new HttpStreamError(
              response.status,
              response.statusText || `HTTP ${response.status}`,
              response,
            );
          }

          const envelopeBuffer = await response.arrayBuffer();
          if (this.destroyed || this.stats.aborted) {
            return;
          }

          const activeMaskKey = credentials.getMaskKeyBytes() ?? maskKey;
          const cleanBuffer = unwrapStreamEnvelope(envelopeBuffer, activeMaskKey);

          let responseData: string | ArrayBuffer | Record<string, unknown>;
          if (context.responseType === 'arraybuffer') {
            responseData = cleanBuffer;
          } else if (context.responseType === 'json') {
            const decodedText = new TextDecoder('utf-8').decode(cleanBuffer);
            responseData = JSON.parse(decodedText) as Record<string, unknown>;
          } else {
            responseData = new TextDecoder('utf-8').decode(cleanBuffer);
          }

          this.clearTimers();
          this.stats.loading.end = Math.max(performance.now(), firstByteAt);
          this.stats.loaded = cleanBuffer.byteLength;
          this.stats.total = cleanBuffer.byteLength;

          if (callbacks.onProgress) {
            const progressData =
              typeof responseData === 'string' || responseData instanceof ArrayBuffer
                ? responseData
                : cleanBuffer;
            callbacks.onProgress(this.stats, context, progressData, response);
          }

          callbacks.onSuccess(
            {
              url: response.url || context.url,
              data: responseData,
              code: response.status,
              text: response.statusText,
            },
            this.stats,
            context,
            response,
          );
        })
        .catch((err: unknown) => {
          this.clearTimers();
          if (this.destroyed || this.stats.aborted) {
            return;
          }

          const statusCode = err instanceof HttpStreamError ? err.code : 0;
          const errorText = err instanceof Error ? err.message : 'Protected stream load failed';
          const networkDetails =
            err instanceof HttpStreamError ? err.networkResponse : this.response;

          // Never retry auth/policy denials (401/403/400/404); only retry transient network or 5xx errors.
          const isRetryableStatus = statusCode === 0 || statusCode >= 500;
          const errorRetry = config.loadPolicy.errorRetry;
          if (isRetryableStatus && errorRetry && this.stats.retry < errorRetry.maxNumRetry) {
            this.scheduleRetry(errorRetry);
            return;
          }

          callbacks.onError(
            { code: statusCode, text: errorText },
            context,
            networkDetails,
            this.stats,
          );
        });
    }
  };
}
