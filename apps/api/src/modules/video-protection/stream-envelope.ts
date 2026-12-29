import { createHmac, timingSafeEqual } from 'node:crypto';
import { Transform, type TransformCallback } from 'node:stream';

/**
 * 16-byte binary envelope header prepended to all protected HLS responses
 * (manifest, AES-128 key, and media segments) before XOR masking so sniffers
 * and downloaders never observe plaintext `#EXTM3U`, a raw 16-byte key, or
 * valid MPEG-TS (`0x47`) / MP4 headers on the wire.
 */
export const STREAM_ENVELOPE_MAGIC = Buffer.from([
  0x49, 0x4e, 0x46, 0x58, // INFX
  0x53, 0x54, 0x52, 0x01, // STR\x01
  0x8f, 0x3a, 0xc7, 0x19,
  0x5e, 0xb2, 0x04, 0xd1,
]);

export const STREAM_ENVELOPE_MAGIC_LENGTH = STREAM_ENVELOPE_MAGIC.length;
export const STREAM_MASK_KEY_BYTES = 32;
const SAFE_CHUNK_HANDLE_REGEX = /^[A-Za-z0-9_-]{3,200}$/;
const SAFE_SHA256_HEX_REGEX = /^[0-9a-f]{64}$/;

export function assertValidMaskKeyBuffer(maskKey: Buffer): void {
  if (!Buffer.isBuffer(maskKey) || maskKey.length !== STREAM_MASK_KEY_BYTES) {
    throw new Error(`Stream maskKey must be exactly ${STREAM_MASK_KEY_BYTES} bytes.`);
  }
}

export function decodeMaskKeyBase64(maskKeyBase64: string): Buffer | null {
  if (typeof maskKeyBase64 !== 'string' || !maskKeyBase64.trim()) {
    return null;
  }
  try {
    const decoded = Buffer.from(maskKeyBase64.trim(), 'base64');
    if (decoded.length !== STREAM_MASK_KEY_BYTES) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function wrapStreamBuffer(payload: Buffer, maskKey: Buffer): Buffer {
  assertValidMaskKeyBuffer(maskKey);
  const out = Buffer.allocUnsafe(STREAM_ENVELOPE_MAGIC_LENGTH + payload.length);
  STREAM_ENVELOPE_MAGIC.copy(out, 0);
  for (let i = 0; i < payload.length; i += 1) {
    out[STREAM_ENVELOPE_MAGIC_LENGTH + i] = payload[i] ^ maskKey[i & 31];
  }
  return out;
}

export function unwrapStreamBuffer(envelope: Buffer, maskKey: Buffer): Buffer {
  assertValidMaskKeyBuffer(maskKey);
  if (envelope.length < STREAM_ENVELOPE_MAGIC_LENGTH) {
    throw new Error('Protected stream envelope is truncated.');
  }
  const receivedMagic = envelope.subarray(0, STREAM_ENVELOPE_MAGIC_LENGTH);
  if (!receivedMagic.equals(STREAM_ENVELOPE_MAGIC)) {
    throw new Error('Invalid protected stream envelope header.');
  }
  const payloadLength = envelope.length - STREAM_ENVELOPE_MAGIC_LENGTH;
  const out = Buffer.allocUnsafe(payloadLength);
  for (let i = 0; i < payloadLength; i += 1) {
    out[i] = envelope[STREAM_ENVELOPE_MAGIC_LENGTH + i] ^ maskKey[i & 31];
  }
  return out;
}

export function createStreamEnvelopeTransform(maskKey: Buffer): Transform {
  assertValidMaskKeyBuffer(maskKey);
  let headerEmitted = false;
  let offset = 0;

  return new Transform({
    transform(chunk: Buffer, _encoding: BufferEncoding, callback: TransformCallback) {
      try {
        if (!headerEmitted) {
          this.push(STREAM_ENVELOPE_MAGIC);
          headerEmitted = true;
        }
        const masked = Buffer.allocUnsafe(chunk.length);
        for (let i = 0; i < chunk.length; i += 1) {
          masked[i] = chunk[i] ^ maskKey[(offset + i) & 31];
        }
        offset = (offset + chunk.length) & 31;
        callback(null, masked);
      } catch (err) {
        callback(err instanceof Error ? err : new Error(String(err)));
      }
    },
    flush(callback: TransformCallback) {
      if (!headerEmitted) {
        this.push(STREAM_ENVELOPE_MAGIC);
        headerEmitted = true;
      }
      callback();
    },
  });
}

/**
 * Encodes a segment filename (e.g. `seg_000.ts`) into an extensionless URL-safe handle
 * so `.ts` / `.m4s` / `.mp4` never appear in request paths or query strings.
 */
export function encodeSegmentHandle(segmentName: string): string {
  return Buffer.from(segmentName, 'utf8').toString('base64url');
}

export function decodeSegmentHandle(chunkId: string): string | null {
  const trimmed = String(chunkId ?? '').trim();
  if (!SAFE_CHUNK_HANDLE_REGEX.test(trimmed)) {
    return null;
  }
  try {
    const decoded = Buffer.from(trimmed, 'base64url').toString('utf8');
    if (!decoded || encodeSegmentHandle(decoded) !== trimmed) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function computeStreamProof(params: {
  maskKey: Buffer;
  sessionId: string;
  videoId: string;
  resource: string;
}): string {
  assertValidMaskKeyBuffer(params.maskKey);
  return createHmac('sha256', params.maskKey)
    .update(`infx-stream-v1:${params.sessionId}:${params.videoId}:${params.resource}`, 'utf8')
    .digest('hex');
}

export function verifyStreamProof(params: {
  receivedProof: string | undefined;
  maskKey: Buffer;
  sessionId: string;
  videoId: string;
  resource: string;
}): boolean {
  if (typeof params.receivedProof !== 'string') {
    return false;
  }
  const normalized = params.receivedProof.trim().toLowerCase();
  if (!SAFE_SHA256_HEX_REGEX.test(normalized)) {
    return false;
  }
  const expected = computeStreamProof({
    maskKey: params.maskKey,
    sessionId: params.sessionId,
    videoId: params.videoId,
    resource: params.resource,
  });
  return timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(normalized, 'utf8'));
}
