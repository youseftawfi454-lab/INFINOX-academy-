import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COURSE_CARD_ENTRANCE_DURATION,
  COURSE_CARD_ENTRANCE_MAX_INDEX,
  COURSE_CARD_ENTRANCE_STAGGER_STEP,
  COURSE_CARD_VIEWPORT_OPTIONS,
  DASHBOARD_CARD_HOVER_SHADOW,
  DASHBOARD_CARD_REST_SHADOW,
  DASHBOARD_CARD_SPRING,
  DASHBOARD_CHART_HOVER_SHADOW,
  KPI_COUNTUP_DURATION,
  KPI_COUNTUP_EASE,
  KPI_ENTRANCE_DURATION,
  KPI_ENTRANCE_MAX_INDEX,
  KPI_ENTRANCE_STAGGER_STEP,
  KPI_VIEWPORT_OPTIONS,
  formatKpiCountUpFrame,
  getCourseCardEntranceDelay,
  getCourseCardEntranceMotionProps,
  getCourseCardHoverAnimation,
  getDashboardCardHoverAnimation,
  getDashboardCardTapAnimation,
  getKpiCardEntranceDelay,
  getKpiCardEntranceMotionProps,
  getKpiCountUpTransition,
  getKpiIconMotionVariants,
  parseKpiCountUpValue,
  shouldStartKpiCountUp,
  type DashboardCardAccent,
} from './card-motion';

test('spring config uses crisp non-overshooting physics', () => {
  assert.equal(DASHBOARD_CARD_SPRING.type, 'spring');
  assert.ok(DASHBOARD_CARD_SPRING.stiffness >= 300);
  assert.ok(DASHBOARD_CARD_SPRING.damping >= 20);
  assert.ok(DASHBOARD_CARD_SPRING.mass > 0 && DASHBOARD_CARD_SPRING.mass <= 1);
});

test('all accents produce elevated shadows and subtle KPI scale', () => {
  const accents: DashboardCardAccent[] = ['copper', 'gold', 'emerald', 'neutral'];
  for (const accent of accents) {
    const hover = getDashboardCardHoverAnimation('kpi', accent, false);
    assert.ok(hover, `Expected hover animation for accent ${accent}`);
    assert.ok(hover.scale > 1 && hover.scale <= 1.04);
    assert.ok(hover.y < 0);
    assert.equal(hover.boxShadow, DASHBOARD_CARD_HOVER_SHADOW[accent]);
    assert.notEqual(hover.boxShadow, DASHBOARD_CARD_REST_SHADOW);
  }
});

test('chart container uses gentler scale than KPI cards to keep labels crisp', () => {
  const kpi = getDashboardCardHoverAnimation('kpi', 'gold', false);
  const chart = getDashboardCardHoverAnimation('chart', 'gold', false);
  assert.ok(kpi && chart);
  assert.ok(chart.scale > 1 && chart.scale < kpi.scale);
  assert.equal(chart.boxShadow, DASHBOARD_CHART_HOVER_SHADOW);
});

test('quicklink and panel variants return bounded scale and lift', () => {
  const quicklink = getDashboardCardHoverAnimation('quicklink', 'copper', false);
  const panel = getDashboardCardHoverAnimation('panel', 'gold', false);
  assert.ok(quicklink && panel);
  assert.ok(quicklink.scale > 1 && quicklink.scale <= 1.03);
  assert.ok(panel.scale > 1 && panel.scale <= 1.02);
});

test('prefers-reduced-motion disables hover and tap motion completely', () => {
  assert.equal(getDashboardCardHoverAnimation('kpi', 'gold', true), undefined);
  assert.equal(getDashboardCardHoverAnimation('chart', 'copper', true), undefined);
  assert.equal(getDashboardCardHoverAnimation('quicklink', 'neutral', true), undefined);
  assert.equal(getDashboardCardTapAnimation(true), undefined);
});

test('tap animation gently presses card inward when motion is enabled', () => {
  const tap = getDashboardCardTapAnimation(false);
  assert.ok(tap);
  assert.ok(tap.scale < 1 && tap.scale >= 0.97);
});

test('getKpiCardEntranceDelay produces monotonic and bounded stagger delays', () => {
  assert.equal(getKpiCardEntranceDelay(-1), 0);
  assert.equal(getKpiCardEntranceDelay(0), 0);
  assert.equal(getKpiCardEntranceDelay(1), KPI_ENTRANCE_STAGGER_STEP);
  assert.equal(
    getKpiCardEntranceDelay(99),
    KPI_ENTRANCE_MAX_INDEX * KPI_ENTRANCE_STAGGER_STEP,
  );
});

test('KPI card entrance uses subtle compositor-only scale, fade, and once-only viewport options', () => {
  const first = getKpiCardEntranceMotionProps(0, false);
  const fourth = getKpiCardEntranceMotionProps(3, false);

  assert.notEqual(first.initial, false);
  if (first.initial !== false) {
    assert.equal(first.initial.opacity, 0);
    assert.ok(first.initial.scale >= 0.94 && first.initial.scale < 1);
    assert.ok(first.initial.y > 0 && first.initial.y <= 12);
  }
  assert.deepEqual(first.animate, { opacity: 1, scale: 1, y: 0 });
  assert.deepEqual(first.viewport, KPI_VIEWPORT_OPTIONS);
  assert.equal(first.viewport.once, true);
  assert.ok(first.viewport.amount > 0 && first.viewport.amount <= 0.5);
  assert.equal(first.transition.duration, KPI_ENTRANCE_DURATION);
  assert.equal(first.transition.delay, 0);
  assert.ok(fourth.transition.delay > first.transition.delay);
});

test('prefers-reduced-motion disables KPI entrance fade/scale offset and delay', () => {
  const reduced = getKpiCardEntranceMotionProps(4, true);
  assert.equal(reduced.initial, false);
  assert.deepEqual(reduced.animate, { opacity: 1, scale: 1, y: 0 });
  assert.equal(reduced.transition.duration, 0);
  assert.equal(reduced.transition.delay, 0);
});

test('parseKpiCountUpValue handles integers, grouped strings, percentages, ratings, zero, and text', () => {
  const integer = parseKpiCountUpValue(1284);
  assert.equal(integer.animatable, true);
  assert.equal(integer.target, 1284);
  assert.equal(integer.decimals, 0);
  assert.equal(integer.useGrouping, false);
  assert.equal(formatKpiCountUpFrame(0, integer), '0');
  assert.equal(formatKpiCountUpFrame(642.4, integer), '642');
  assert.equal(formatKpiCountUpFrame(1284, integer), '1284');

  const grouped = parseKpiCountUpValue('1,284');
  assert.equal(grouped.animatable, true);
  assert.equal(grouped.target, 1284);
  assert.equal(grouped.useGrouping, true);
  assert.equal(formatKpiCountUpFrame(642, grouped), '642');
  assert.equal(formatKpiCountUpFrame(1284, grouped), '1,284');

  const pct = parseKpiCountUpValue('+92%');
  assert.equal(pct.animatable, true);
  assert.equal(pct.prefix, '+');
  assert.equal(pct.suffix, '%');
  assert.equal(formatKpiCountUpFrame(45.6, pct), '+46%');
  assert.equal(formatKpiCountUpFrame(92, pct), '+92%');

  const rating = parseKpiCountUpValue('4.8 / 5');
  assert.equal(rating.animatable, true);
  assert.equal(rating.target, 4.8);
  assert.equal(rating.decimals, 1);
  assert.equal(rating.suffix, ' / 5');
  assert.equal(formatKpiCountUpFrame(0, rating), '0.0 / 5');
  assert.equal(formatKpiCountUpFrame(4.8, rating), '4.8 / 5');

  const zero = parseKpiCountUpValue(0);
  assert.equal(zero.animatable, false);
  assert.equal(formatKpiCountUpFrame(0, zero), '0');

  const statusText = parseKpiCountUpValue('SUCCEEDED');
  assert.equal(statusText.animatable, false);
  assert.equal(formatKpiCountUpFrame(100, statusText), 'SUCCEEDED');

  const dash = parseKpiCountUpValue('—');
  assert.equal(dash.animatable, false);
  assert.equal(formatKpiCountUpFrame(5, dash), '—');
});

test('shouldStartKpiCountUp waits for viewport entry and respects reduced motion', () => {
  assert.equal(
    shouldStartKpiCountUp({ enabled: true, animatable: true, reducedMotion: false, inView: false }),
    false,
  );
  assert.equal(
    shouldStartKpiCountUp({ enabled: true, animatable: true, reducedMotion: false, inView: true }),
    true,
  );
  assert.equal(
    shouldStartKpiCountUp({ enabled: true, animatable: true, reducedMotion: true, inView: true }),
    false,
  );
  assert.equal(
    shouldStartKpiCountUp({ enabled: true, animatable: false, reducedMotion: false, inView: true }),
    false,
  );
});

test('getKpiCountUpTransition aligns with card entrance stagger and disables under reduced motion', () => {
  const active = getKpiCountUpTransition(2, false);
  assert.equal(active.duration, KPI_COUNTUP_DURATION);
  assert.equal(active.delay, getKpiCardEntranceDelay(2));
  assert.deepEqual(active.ease, KPI_COUNTUP_EASE);

  const reduced = getKpiCountUpTransition(2, true);
  assert.equal(reduced.duration, 0);
  assert.equal(reduced.delay, 0);
});

test('getKpiIconMotionVariants provides subtle spring scale on hover and disables under reduced motion', () => {
  const variants = getKpiIconMotionVariants(false);
  assert.ok(variants);
  assert.equal(variants.rest.scale, 1);
  assert.ok(variants.hover.scale > 1 && variants.hover.scale <= 1.1);
  assert.ok(variants.tap.scale < 1);
  assert.equal(getKpiIconMotionVariants(true), undefined);
});

test('getCourseCardEntranceDelay staggers monotonically and caps maximum delay', () => {
  assert.equal(getCourseCardEntranceDelay(-2), 0);
  assert.equal(getCourseCardEntranceDelay(0), 0);
  assert.equal(getCourseCardEntranceDelay(2), 2 * COURSE_CARD_ENTRANCE_STAGGER_STEP);
  assert.equal(
    getCourseCardEntranceDelay(50),
    COURSE_CARD_ENTRANCE_MAX_INDEX * COURSE_CARD_ENTRANCE_STAGGER_STEP,
  );
});

test('course card entrance uses subtle compositor-only fade/scale and once-only viewport trigger', () => {
  const first = getCourseCardEntranceMotionProps(0, false);
  const third = getCourseCardEntranceMotionProps(2, false);

  assert.notEqual(first.initial, false);
  if (first.initial !== false) {
    assert.equal(first.initial.opacity, 0);
    assert.ok(first.initial.scale >= 0.94 && first.initial.scale < 1);
    assert.ok(first.initial.y > 0 && first.initial.y <= 16);
  }
  assert.deepEqual(first.whileInView, { opacity: 1, scale: 1, y: 0 });
  assert.deepEqual(first.viewport, COURSE_CARD_VIEWPORT_OPTIONS);
  assert.equal(first.viewport.once, true);
  assert.equal(first.transition.duration, COURSE_CARD_ENTRANCE_DURATION);
  assert.ok(third.transition.delay > first.transition.delay);

  const reduced = getCourseCardEntranceMotionProps(3, true);
  assert.equal(reduced.initial, false);
  assert.deepEqual(reduced.whileInView, { opacity: 1, scale: 1, y: 0 });
  assert.equal(reduced.transition.duration, 0);
  assert.equal(reduced.transition.delay, 0);
});

test('course card hover uses copper glow for unlocked, gold for locked, and disables for reduced motion', () => {
  const unlocked = getCourseCardHoverAnimation(false, false);
  const locked = getCourseCardHoverAnimation(true, false);

  assert.ok(unlocked && locked);
  assert.ok(unlocked.scale > 1 && unlocked.scale <= 1.03);
  assert.ok(unlocked.y < 0);
  assert.equal(unlocked.boxShadow, DASHBOARD_CARD_HOVER_SHADOW.copper);
  assert.equal(locked.boxShadow, DASHBOARD_CARD_HOVER_SHADOW.gold);
  assert.equal(getCourseCardHoverAnimation(false, true), undefined);
  assert.equal(getCourseCardHoverAnimation(true, true), undefined);
});
