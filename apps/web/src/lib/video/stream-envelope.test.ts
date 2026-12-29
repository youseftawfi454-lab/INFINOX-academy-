import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import test from 'node:test';
import {
  computeStreamProof,
  decodeMaskKeyBase64,
  extractStreamResourceFromUrl,
  hmacSha256Hex,
  STREAM_ENVELOPE_MAGIC,
  STREAM_ENVELOPE_MAGIC_LENGTH,
  unwrapStreamEnvelope,
} from './stream-envelope';

function wrapLikeApi(payload: Uint8Array, maskKey: Uint8Array): ArrayBuffer {
  const out = new Uint8Array(STREAM_ENVELOPE_MAGIC_LENGTH + payload.length);
  out.set(STREAM_ENVELOPE_MAGIC, 0);
  for (let i = 0; i < payload.length; i += 1) {
    out[STREAM_ENVELOPE_MAGIC_LENGTH + i] = payload[i] ^ maskKey[i % maskKey.length];
  }
  return out.buffer;
}

test('decodeMaskKeyBase64 validates 32-byte keys', () => {
  const key = randomBytes(32);
  const decoded = decodeMaskKeyBase64(key.toString('base64'));
  assert.deepEqual(Buffer.from(decoded), key);
  assert.throws(() => decodeMaskKeyBase64(randomBytes(16).toString('base64')));
});

test('unwrapStreamEnvelope removes 16-byte magic header and XOR-unmasks payload in RAM', () => {
  const maskKey = new Uint8Array(randomBytes(32));
  const plainManifest = new TextEncoder().encode(
    '#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="/api/v1/video-stream/vid_1/k"\n/api/v1/video-stream/vid_1/c/c2VnXzAwMC50cw\n',
  );
  const envelope = wrapLikeApi(plainManifest, maskKey);

  // Wrapped envelope must not reveal #EXTM3U text at the beginning.
  assert.equal(new Uint8Array(envelope)[0], STREAM_ENVELOPE_MAGIC[0]);
  assert.notEqual(new TextDecoder().decode(envelope).slice(0, 7), '#EXTM3U');

  const cleanBuffer = unwrapStreamEnvelope(envelope, maskKey);
  assert.equal(new TextDecoder().decode(cleanBuffer), new TextDecoder().decode(plainManifest));
});

test('unwrapStreamEnvelope rejects corrupted magic header or truncated buffer', () => {
  const maskKey = new Uint8Array(randomBytes(32));
  const valid = new Uint8Array(wrapLikeApi(new TextEncoder().encode('hello'), maskKey));
  valid[4] ^= 0xff;
  assert.throws(() => unwrapStreamEnvelope(valid.buffer, maskKey));
  assert.throws(() => unwrapStreamEnvelope(new ArrayBuffer(8), maskKey));
});

test('hmacSha256Hex & computeStreamProof match Node.js createHmac byte-for-byte', () => {
  const maskKey = randomBytes(32);
  const msg = 'infx-stream-v1:sess-123:vid_abc:c/c2VnXzAwMC50cw';
  const expected = createHmac('sha256', maskKey).update(msg, 'utf8').digest('hex');

  assert.equal(hmacSha256Hex(new Uint8Array(maskKey), msg), expected);
  assert.equal(
    computeStreamProof({
      maskKey: new Uint8Array(maskKey),
      sessionId: 'sess-123',
      videoId: 'vid_abc',
      resource: 'c/c2VnXzAwMC50cw',
    }),
    expected,
  );
});

test('extractStreamResourceFromUrl parses extensionless /m, /k, and /c/<handle> routes cleanly', () => {
  assert.deepEqual(extractStreamResourceFromUrl('/api/v1/video-stream/vid_99/m'), {
    videoId: 'vid_99',
    resource: 'm',
  });
  assert.deepEqual(
    extractStreamResourceFromUrl('https://api.example.com/api/v1/video-stream/vid_99/k'),
    {
      videoId: 'vid_99',
      resource: 'k',
    },
  );
  assert.deepEqual(
    extractStreamResourceFromUrl('/api/v1/video-stream/vid_99/c/c2VnXzAwMC50cw'),
    {
      videoId: 'vid_99',
      resource: 'c/c2VnXzAwMC50cw',
    },
  );
  assert.equal(extractStreamResourceFromUrl('/api/v1/video-stream/vid_99/playlist.m3u8'), null);
});
