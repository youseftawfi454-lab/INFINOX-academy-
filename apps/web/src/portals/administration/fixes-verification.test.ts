import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCourseCreatePayload,
  buildSafeCourseSlug,
  formatDurationLabel,
  formatFileSize,
  isSupportedVideoFile,
} from './course-upload-helpers';
import { buildClientRegisterRequest } from '../clients/api';
import { ProblemDetailsError } from '../../lib/api/http-client';
import { getFriendlyErrorCopy, sanitizeUserMessage } from '../../lib/i18n/friendly-error';

test('isSupportedVideoFile accepts MP4, MOV, and M4V files and rejects unsupported types', () => {
  assert.equal(isSupportedVideoFile({ name: 'lesson1.mp4', type: 'video/mp4' }), true);
  assert.equal(isSupportedVideoFile({ name: 'CLIP.MOV', type: 'application/octet-stream' }), true);
  assert.equal(isSupportedVideoFile({ name: 'intro.m4v', type: '' }), true);
  assert.equal(isSupportedVideoFile({ name: 'renamed_mp4', type: 'video/quicktime' }), true);
  assert.equal(isSupportedVideoFile({ name: 'doc.pdf', type: 'application/pdf' }), false);
  assert.equal(isSupportedVideoFile({ name: 'image.png', type: 'image/png' }), false);
});

test('formatFileSize and formatDurationLabel format numbers cleanly', () => {
  assert.equal(formatFileSize(0), '—');
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(1024 * 1024 * 12.5), '12.5 MB');
  assert.equal(formatDurationLabel(0), '—');
  assert.equal(formatDurationLabel(125), '02:05');
  assert.equal(formatDurationLabel(3723), '1:02:03');
});

test('buildSafeCourseSlug generates valid kebab-case ASCII slug for Arabic-only titles', () => {
  assert.equal(buildSafeCourseSlug('', 'Intro To Forex', 'مقدمة'), 'intro-to-forex');
  assert.equal(buildSafeCourseSlug('Custom Slug! 123', '', ''), 'custom-slug-123');
  const arSlug = buildSafeCourseSlug('', '', 'أساسيات إدارة المخاطر في التداول');
  assert.match(arSlug, /^[a-z0-9-]+$/);
  assert.ok(arSlug.startsWith('course-'));
});

test('buildCourseCreatePayload auto-fills optional English, summary, and description from Arabic title', () => {
  const payload = buildCourseCreatePayload({
    titleAr: 'دورة التحليل الفني المتقدم',
    levelId: 'lvl-1',
    requiredTier: 'ACADEMY_FREE',
    targetPlatforms: [],
    publishStatus: 'DRAFT',
    thumbnailKey: '  https://cdn.example.com/cover.jpg  ',
  });
  assert.equal(payload.titleEn, 'دورة التحليل الفني المتقدم');
  assert.equal(payload.summaryAr, 'دورة التحليل الفني المتقدم');
  assert.equal(payload.summaryEn, 'دورة التحليل الفني المتقدم');
  assert.ok(payload.descriptionAr.length >= 10);
  assert.ok(payload.descriptionEn.length >= 10);
  assert.deepEqual(payload.targetPlatforms, ['MT5']);
  assert.equal(payload.thumbnailKey, 'https://cdn.example.com/cover.jpg');
  assert.match(payload.slug, /^[a-z0-9-]+$/);
});

test('buildClientRegisterRequest strictly allows only RegisterDto properties', () => {
  const req = buildClientRegisterRequest({
    email: ' student@example.com ',
    password: 'StrongPassword1!',
    fullName: ' أحمد علي ',
    preferredLocale: 'ar',
    certificateDisplayMode: 'FULL_NAME',
    // Simulate unexpected extra field trying to slip through
    ...({ role: 'SUPER_ADMIN', confirmPassword: 'StrongPassword1!' } as Record<string, unknown>),
  });
  assert.deepEqual(Object.keys(req).sort(), [
    'certificateDisplayMode',
    'clientMode',
    'email',
    'fullName',
    'password',
    'preferredLocale',
  ]);
  assert.equal(req.email, 'student@example.com');
  assert.equal(req.fullName, 'أحمد علي');
});

test('friendly-error never leaks generic English validation messages or technical secrets', () => {
  assert.equal(sanitizeUserMessage('Bad Request', 'رسالة بديلة'), 'رسالة بديلة');
  assert.equal(sanitizeUserMessage('Request validation failed.', 'رسالة بديلة'), 'رسالة بديلة');
  assert.equal(
    sanitizeUserMessage('FFmpeg AES-128 error at /home/infinox/video-storage', 'رسالة بديلة'),
    'رسالة بديلة',
  );

  const validationErr = new ProblemDetailsError({
    status: 400,
    code: 'VALIDATION_ERROR',
    title: 'Bad Request',
    detail: 'Request validation failed.',
    fieldErrors: [
      { field: 'email', code: 'INVALID_EMAIL', message: 'email must be an email' },
      { field: 'password', code: 'WEAK_PASSWORD', message: 'password failed validation rules.' },
    ],
  });
  const friendlyValidation = getFriendlyErrorCopy({ error: validationErr, locale: 'ar' });
  assert.ok(!/request validation failed|bad request/i.test(friendlyValidation.detail));
  assert.equal(friendlyValidation.fieldErrors.length, 2);
  assert.equal(friendlyValidation.fieldErrors[0].label, 'البريد الإلكتروني');

  const duplicateEmailErr = new ProblemDetailsError({
    status: 409,
    code: 'AUTH_EMAIL_IN_USE',
    title: 'Conflict',
    detail: 'Email already exists',
  });
  const friendlyDup = getFriendlyErrorCopy({ error: duplicateEmailErr, locale: 'ar' });
  assert.equal(friendlyDup.showLoginCta, true);

  const invalidMp4Err = new ProblemDetailsError({
    status: 400,
    code: 'INVALID_MP4_SIGNATURE',
    title: 'Bad Request',
    detail: 'Invalid file',
  });
  const friendlyMp4 = getFriendlyErrorCopy({ error: invalidMp4Err, locale: 'ar' });
  assert.ok(friendlyMp4.detail.length > 10);
  assert.ok(!/ffmpeg|hls|aes/i.test(friendlyMp4.detail));
});
