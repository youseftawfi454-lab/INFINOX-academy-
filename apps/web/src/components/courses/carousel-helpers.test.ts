import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyEdgeRubberBand,
  clampBoundedIndex,
  clampSlideIndex,
  computeCardDepthStyle,
  filterCatalogCoursesByTrackAndPlatform,
  isCleanTap,
  resolveCourseShowcaseMeta,
  resolveLevelTrackMetaByCode,
  resolveSwipeDeltaDirection,
  resolveVelocitySnapStep,
  TRADING_PLATFORM_OPTIONS,
} from './carousel-helpers';
import type { FeaturedCourseItem } from '../../lib/api/types';

test('resolveCourseShowcaseMeta separates level badge from track badge and assigns platform badges', () => {
  const sample: FeaturedCourseItem = {
    id: 'c-2',
    slug: 'market-structure-liquidity',
    levelCode: '02',
    titleAr: 'هيكل السوق',
    titleEn: 'Market Structure',
    summaryAr: 'ملخص',
    summaryEn: 'Summary',
    lessonsCount: 18,
    durationHours: 9,
    requiredTierLabelAr: 'حساب تجريبي',
    requiredTierLabelEn: 'Demo Trader',
  };

  const meta = resolveCourseShowcaseMeta(sample);
  assert.equal(meta.levelCode, '02');
  assert.equal(meta.levelLabelAr, 'متوسط');
  assert.equal(meta.trackLabelAr, 'فئات الأصول');
  assert.notEqual(meta.levelLabelAr, meta.trackLabelAr);
  assert.ok(meta.platforms.includes('MT4'));
  assert.ok(meta.platforms.includes('MT5'));
});

test('clampSlideIndex wraps cleanly in both directions', () => {
  assert.equal(clampSlideIndex(-1, 4), 3);
  assert.equal(clampSlideIndex(4, 4), 0);
  assert.equal(clampSlideIndex(2, 4), 2);
  assert.equal(clampSlideIndex(3, 0), 0);
});

test('clampBoundedIndex clamps safely to carousel edges', () => {
  assert.equal(clampBoundedIndex(-2, 4), 0);
  assert.equal(clampBoundedIndex(5, 4), 3);
  assert.equal(clampBoundedIndex(2, 4), 2);
  assert.equal(clampBoundedIndex(1, 0), 0);
});

test('resolveSwipeDeltaDirection respects RTL and LTR swipe semantics', () => {
  assert.equal(resolveSwipeDeltaDirection(15, 'ltr'), 0);
  assert.equal(resolveSwipeDeltaDirection(-60, 'ltr'), 1);
  assert.equal(resolveSwipeDeltaDirection(60, 'ltr'), -1);
  assert.equal(resolveSwipeDeltaDirection(60, 'rtl'), 1);
  assert.equal(resolveSwipeDeltaDirection(-60, 'rtl'), -1);
});

test('applyEdgeRubberBand dampens only overscroll beyond first and last cards', () => {
  // LTR dragging right at first slide (trying prev) should dampen
  const ltrStartOverscroll = applyEdgeRubberBand(200, 0, 4, 'ltr');
  assert.ok(ltrStartOverscroll > 0 && ltrStartOverscroll < 80);

  // LTR dragging left at first slide (trying next) stays 1:1
  assert.equal(applyEdgeRubberBand(-120, 0, 4, 'ltr'), -120);

  // RTL dragging left at first slide (trying prev) should dampen
  const rtlStartOverscroll = applyEdgeRubberBand(-200, 0, 4, 'rtl');
  assert.ok(rtlStartOverscroll < 0 && rtlStartOverscroll > -80);

  // RTL dragging right at last slide (trying next) should dampen
  const rtlEndOverscroll = applyEdgeRubberBand(200, 3, 4, 'rtl');
  assert.ok(rtlEndOverscroll > 0 && rtlEndOverscroll < 80);

  // Middle slide stays 1:1 in both directions
  assert.equal(applyEdgeRubberBand(95, 1, 4, 'ltr'), 95);
  assert.equal(applyEdgeRubberBand(-95, 1, 4, 'rtl'), -95);
});

test('resolveVelocitySnapStep handles flick velocity and distance threshold in RTL and LTR', () => {
  // Slow short drag snaps back
  assert.equal(resolveVelocitySnapStep(-24, -0.1, 400, 'ltr'), 0);
  // Fast short flick advances in LTR
  assert.equal(resolveVelocitySnapStep(-20, -0.65, 400, 'ltr'), 1);
  // Fast short flick advances in RTL (dragging right = next)
  assert.equal(resolveVelocitySnapStep(20, 0.65, 400, 'rtl'), 1);
  // Slow drag past 20% width advances
  assert.equal(resolveVelocitySnapStep(-100, -0.1, 400, 'ltr'), 1);
  assert.equal(resolveVelocitySnapStep(-100, -0.1, 400, 'rtl'), -1);
});

test('computeCardDepthStyle interpolates scale, opacity, and RTL/LTR rotateY during live drag', () => {
  const activeLtr = computeCardDepthStyle(1, 1, 0, 400, 'ltr');
  assert.equal(activeLtr.scale, 1);
  assert.equal(activeLtr.opacity, 1);
  assert.equal(activeLtr.rotateYDeg, 0);
  assert.equal(activeLtr.isCenterFocus, true);

  const nextPeekLtr = computeCardDepthStyle(2, 1, 0, 400, 'ltr');
  assert.equal(nextPeekLtr.scale, 0.93);
  assert.equal(nextPeekLtr.opacity, 0.55);
  assert.equal(nextPeekLtr.rotateYDeg, -5);
  assert.equal(nextPeekLtr.isCenterFocus, false);

  const nextPeekRtl = computeCardDepthStyle(2, 1, 0, 400, 'rtl');
  assert.equal(nextPeekRtl.rotateYDeg, 5);

  // Dragging halfway toward next slide in LTR brings card 2 closer to scale 1
  const midDragNext = computeCardDepthStyle(2, 1, -200, 400, 'ltr');
  assert.ok(midDragNext.scale > nextPeekLtr.scale && midDragNext.scale < 1);
  assert.ok(midDragNext.opacity > nextPeekLtr.opacity && midDragNext.opacity < 1);
});

test('isCleanTap allows small taps and blocks drag releases', () => {
  assert.equal(isCleanTap(0), true);
  assert.equal(isCleanTap(6), true);
  assert.equal(isCleanTap(9), false);
  assert.equal(isCleanTap(-18), false);
});

test('resolveLevelTrackMetaByCode falls back safely to level 01 for unknown codes', () => {
  const unknown = resolveLevelTrackMetaByCode('99');
  assert.equal(unknown.levelCode, '01');
  assert.equal(unknown.trackLabelEn, 'Market Basics');
  assert.deepEqual([...TRADING_PLATFORM_OPTIONS], ['MT4', 'MT5', 'IX App', 'IX Social']);
});

test('filterCatalogCoursesByTrackAndPlatform filters by level track, platform, and combined criteria', () => {
  const sampleCourses = [
    { id: 'c1', level: { code: '01' } },
    { id: 'c2', level: { code: '02' } },
    { id: 'c3', level: { code: '03' } },
    { id: 'c4', level: { code: '04' } },
  ];

  assert.deepEqual(
    filterCatalogCoursesByTrackAndPlatform(sampleCourses, {}).map((c) => c.id),
    ['c1', 'c2', 'c3', 'c4'],
  );
  assert.deepEqual(
    filterCatalogCoursesByTrackAndPlatform(sampleCourses, { levelCode: '02' }).map((c) => c.id),
    ['c2'],
  );
  assert.deepEqual(
    filterCatalogCoursesByTrackAndPlatform(sampleCourses, { platform: 'IX App' }).map((c) => c.id),
    ['c1', 'c3', 'c4'],
  );
  assert.deepEqual(
    filterCatalogCoursesByTrackAndPlatform(sampleCourses, { platform: 'MT4' }).map((c) => c.id),
    ['c1', 'c2', 'c4'],
  );
  assert.deepEqual(
    filterCatalogCoursesByTrackAndPlatform(sampleCourses, {
      levelCode: '02',
      platform: 'IX App',
    }).map((c) => c.id),
    [],
  );
});
