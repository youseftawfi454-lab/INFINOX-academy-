import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CATALOG_CARD_ENTRANCE_DURATION,
  CATALOG_CARD_ENTRANCE_EASE,
  CATALOG_CARD_HOVER_SHADOW_DARK,
  CATALOG_CARD_HOVER_SHADOW_LIGHT,
  CATALOG_CARD_REST_SHADOW_DARK,
  CATALOG_CARD_REST_SHADOW_LIGHT,
  CATALOG_HOVER_EASE,
  CATALOG_HOVER_SHADOW_DURATION,
  CATALOG_HOVER_SPRING,
  CATALOG_STAGGER_DELAY_CHILDREN,
  CATALOG_STAGGER_MAX_INDEX,
  CATALOG_STAGGER_STEP,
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
  getCatalogCardArrowVariants,
  getCatalogCardBannerGlowVariants,
  getCatalogCardEntranceDelay,
  getCatalogCardEntranceProps,
  getCatalogCardHoverAnimation,
  getCatalogCardHoverTransition,
  getCatalogCardHoverVariants,
  getCatalogCardIconVariants,
  getCatalogCardRestShadow,
  getCatalogCardSheenVariants,
  getCatalogGridVariants,
  getCourseCardEntranceDelay,
  getCourseCardEntranceMotionProps,
  getCourseCardHoverAnimation,
  DASHBOARD_CHART_BAR_DURATION,
  DASHBOARD_CHART_BAR_STAGGER,
  DASHBOARD_PANEL_ENTRANCE_DURATION,
  DASHBOARD_PANEL_MAX_INDEX,
  DASHBOARD_PANEL_STAGGER_STEP,
  DASHBOARD_PANEL_VIEWPORT_OPTIONS,
  DASHBOARD_RING_DURATION,
  getDashboardBarMotionProps,
  getDashboardCardHoverAnimation,
  getDashboardCardTapAnimation,
  getDashboardPanelEntranceDelay,
  getDashboardPanelEntranceMotionProps,
  getDashboardRingMotionProps,
  QUICKLINK_CARD_SPRING,
  getKpiCardEntranceDelay,
  getKpiCardEntranceMotionProps,
  getKpiCountUpTransition,
  getKpiIconMotionVariants,
  getKpiSheenVariants,
  getQuickLinkCardVariants,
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
  assert.equal(getQuickLinkCardVariants('gold', true), undefined);
});

test('getQuickLinkCardVariants uses smooth spring scale, lift, accent glow, and tap press', () => {
  const copper = getQuickLinkCardVariants('copper', false);
  const emerald = getQuickLinkCardVariants('emerald', false);
  assert.ok(copper && emerald);
  assert.equal(copper.rest.scale, 1);
  assert.ok(copper.hover.scale > 1 && copper.hover.scale <= 1.03);
  assert.ok(copper.hover.y < 0);
  assert.equal(copper.hover.boxShadow, DASHBOARD_CARD_HOVER_SHADOW.copper);
  assert.equal(emerald.hover.boxShadow, DASHBOARD_CARD_HOVER_SHADOW.emerald);
  assert.equal(copper.hover.transition, QUICKLINK_CARD_SPRING);
  assert.ok(copper.tap.scale < 1 && copper.tap.scale >= 0.97);
});

test('tap animation gently presses card inward when motion is enabled', () => {
  const tap = getDashboardCardTapAnimation(false);
  assert.ok(tap);
  assert.ok(tap.scale < 1 && tap.scale >= 0.97);
});

test('getKpiCardEntranceDelay produces monotonic and bounded stagger delays across all 12 Admin Overview KPIs', () => {
  assert.equal(getKpiCardEntranceDelay(-1), 0);
  assert.equal(getKpiCardEntranceDelay(0), 0);
  assert.equal(getKpiCardEntranceDelay(1), KPI_ENTRANCE_STAGGER_STEP);
  assert.ok(KPI_ENTRANCE_MAX_INDEX >= 11);
  assert.ok(getKpiCardEntranceDelay(11) > getKpiCardEntranceDelay(7));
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

test('getKpiSheenVariants fades accent bar on hover and disables under reduced motion', () => {
  const active = getKpiSheenVariants(false);
  assert.equal(active.rest.opacity, 0);
  assert.equal(active.hover.opacity, 1);
  assert.equal(active.hover.scaleX, 1);

  const reduced = getKpiSheenVariants(true);
  assert.equal(reduced.rest.opacity, 0);
  assert.equal(reduced.hover.opacity, 0);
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

test('catalog card rest and hover shadows adapt to dark/light mode and locked state', () => {
  assert.equal(getCatalogCardRestShadow(true), CATALOG_CARD_REST_SHADOW_DARK);
  assert.equal(getCatalogCardRestShadow(false), CATALOG_CARD_REST_SHADOW_LIGHT);

  const darkUnlocked = getCatalogCardHoverAnimation({ locked: false, isDark: true });
  const darkLocked = getCatalogCardHoverAnimation({ locked: true, isDark: true });
  const lightUnlocked = getCatalogCardHoverAnimation({ locked: false, isDark: false });
  const lightLocked = getCatalogCardHoverAnimation({ locked: true, isDark: false });

  assert.ok(darkUnlocked && darkLocked && lightUnlocked && lightLocked);
  assert.equal(darkUnlocked.y, -5);
  assert.equal(darkUnlocked.scale, 1.012);
  assert.equal(darkUnlocked.boxShadow, CATALOG_CARD_HOVER_SHADOW_DARK.copper);
  assert.equal(darkLocked.boxShadow, CATALOG_CARD_HOVER_SHADOW_DARK.gold);
  assert.equal(lightUnlocked.boxShadow, CATALOG_CARD_HOVER_SHADOW_LIGHT.copper);
  assert.equal(lightLocked.boxShadow, CATALOG_CARD_HOVER_SHADOW_LIGHT.gold);
  assert.notEqual(darkUnlocked.boxShadow, getCatalogCardRestShadow(true));
  assert.notEqual(lightUnlocked.boxShadow, getCatalogCardRestShadow(false));
});

test('catalog card hover respects custom lift/scale and disables under reduced motion', () => {
  const portal = getCatalogCardHoverAnimation({
    locked: false,
    isDark: true,
    liftY: -4,
    scale: 1.015,
  });
  assert.ok(portal);
  assert.equal(portal.y, -4);
  assert.equal(portal.scale, 1.015);
  assert.equal(
    getCatalogCardHoverAnimation({ locked: false, isDark: true, reducedMotion: true }),
    undefined,
  );
  assert.equal(
    getCatalogCardHoverAnimation({ locked: true, isDark: false, reducedMotion: true }),
    undefined,
  );
});

test('getCatalogCardEntranceDelay staggers monotonically and caps at max index', () => {
  assert.equal(getCatalogCardEntranceDelay(-3), 0);
  assert.equal(getCatalogCardEntranceDelay(0), 0);
  assert.equal(getCatalogCardEntranceDelay(1), CATALOG_STAGGER_STEP);
  assert.equal(getCatalogCardEntranceDelay(3), 3 * CATALOG_STAGGER_STEP);
  assert.equal(
    getCatalogCardEntranceDelay(100),
    CATALOG_STAGGER_MAX_INDEX * CATALOG_STAGGER_STEP,
  );
});

test('getCatalogGridVariants returns stagger timings and zeroes them under reduced motion', () => {
  const normal = getCatalogGridVariants(false);
  assert.equal(normal.visible.transition.staggerChildren, CATALOG_STAGGER_STEP);
  assert.equal(normal.visible.transition.delayChildren, CATALOG_STAGGER_DELAY_CHILDREN);

  const reduced = getCatalogGridVariants(true);
  assert.equal(reduced.visible.transition.staggerChildren, 0);
  assert.equal(reduced.visible.transition.delayChildren, 0);
});

test('getCatalogCardEntranceProps applies uniform staggered opacity/y/scale entrance and disables under reduced motion', () => {
  const first = getCatalogCardEntranceProps(0, false);
  const third = getCatalogCardEntranceProps(2, false);

  assert.notEqual(first.initial, false);
  if (first.initial !== false) {
    assert.equal(first.initial.opacity, 0);
    assert.ok(first.initial.y > 0 && first.initial.y <= 24);
    assert.ok(first.initial.scale >= 0.94 && first.initial.scale < 1);
  }
  assert.deepEqual(first.animate, { opacity: 1, y: 0, scale: 1 });
  assert.equal(first.transition.duration, CATALOG_CARD_ENTRANCE_DURATION);
  assert.equal(first.transition.delay, CATALOG_STAGGER_DELAY_CHILDREN);
  assert.deepEqual(first.transition.ease, CATALOG_CARD_ENTRANCE_EASE);
  assert.ok(third.transition.delay > first.transition.delay);
  assert.equal(
    third.transition.delay,
    CATALOG_STAGGER_DELAY_CHILDREN + 2 * CATALOG_STAGGER_STEP,
  );

  const reduced = getCatalogCardEntranceProps(4, true);
  assert.equal(reduced.initial, false);
  assert.deepEqual(reduced.animate, { opacity: 1, y: 0, scale: 1 });
  assert.equal(reduced.transition.duration, 0);
  assert.equal(reduced.transition.delay, 0);
});

test('catalog hover spring is smooth and coordinates shadow, sheen, banner glow, and RTL arrow variants', () => {
  assert.equal(CATALOG_HOVER_SPRING.type, 'spring');
  assert.ok(CATALOG_HOVER_SPRING.damping >= 26 && CATALOG_HOVER_SPRING.stiffness < DASHBOARD_CARD_SPRING.stiffness);

  const transition = getCatalogCardHoverTransition(false);
  assert.ok('boxShadow' in transition);
  assert.equal(transition.boxShadow.duration, CATALOG_HOVER_SHADOW_DURATION);
  assert.deepEqual(transition.boxShadow.ease, CATALOG_HOVER_EASE);
  assert.deepEqual(getCatalogCardHoverTransition(true), { duration: 0 });

  const sheen = getCatalogCardSheenVariants(false);
  assert.equal(sheen.rest.opacity, 0);
  assert.equal(sheen.hover.opacity, 1);
  assert.equal(sheen.hover.scaleX, 1);
  assert.equal(getCatalogCardSheenVariants(true).hover.opacity, 0);

  const glow = getCatalogCardBannerGlowVariants(false);
  assert.equal(glow.rest.opacity, 0);
  assert.equal(glow.hover.opacity, 1);
  assert.equal(getCatalogCardBannerGlowVariants(true).hover.opacity, 0);

  assert.ok(getCatalogCardArrowVariants(true, false).hover.x < 0);
  assert.ok(getCatalogCardArrowVariants(false, false).hover.x > 0);
  assert.equal(getCatalogCardArrowVariants(true, true).hover.x, 0);
});

test('getCatalogCardHoverVariants and getCatalogCardIconVariants unify lift, shadow glow, and reduced motion', () => {
  const unlockedDark = getCatalogCardHoverVariants({ locked: false, isDark: true });
  assert.equal(unlockedDark.rest.y, 0);
  assert.equal(unlockedDark.rest.scale, 1);
  assert.equal(unlockedDark.rest.boxShadow, CATALOG_CARD_REST_SHADOW_DARK);
  assert.ok(unlockedDark.hover);
  assert.equal(unlockedDark.hover.y, -5);
  assert.equal(unlockedDark.hover.scale, 1.014);
  assert.equal(unlockedDark.hover.boxShadow, CATALOG_CARD_HOVER_SHADOW_DARK.copper);

  const lockedLight = getCatalogCardHoverVariants({ locked: true, isDark: false });
  assert.equal(lockedLight.rest.boxShadow, CATALOG_CARD_REST_SHADOW_LIGHT);
  assert.ok(lockedLight.hover);
  assert.equal(lockedLight.hover.boxShadow, CATALOG_CARD_HOVER_SHADOW_LIGHT.gold);

  const reduced = getCatalogCardHoverVariants({ locked: false, isDark: true, reducedMotion: true });
  assert.equal(reduced.hover, undefined);
  assert.deepEqual(reduced.rest.transition, { duration: 0 });

  const icon = getCatalogCardIconVariants(false);
  assert.ok(icon.hover.scale > 1 && icon.hover.y < 0);
  assert.equal(getCatalogCardIconVariants(true).hover.scale, 1);
  assert.equal(getCatalogCardIconVariants(true).hover.y, 0);
});

test('getDashboardPanelEntranceDelay staggers monotonically and caps at max index', () => {
  assert.equal(getDashboardPanelEntranceDelay(-1), 0);
  assert.equal(getDashboardPanelEntranceDelay(0), 0);
  assert.equal(getDashboardPanelEntranceDelay(2), 2 * DASHBOARD_PANEL_STAGGER_STEP);
  assert.equal(
    getDashboardPanelEntranceDelay(99),
    DASHBOARD_PANEL_MAX_INDEX * DASHBOARD_PANEL_STAGGER_STEP,
  );
});

test('getDashboardPanelEntranceMotionProps provides subtle entrance and respects reduced motion', () => {
  const first = getDashboardPanelEntranceMotionProps(0, false);
  const third = getDashboardPanelEntranceMotionProps(2, false);

  assert.notEqual(first.initial, false);
  if (first.initial !== false) {
    assert.equal(first.initial.opacity, 0);
    assert.ok(first.initial.y > 0 && first.initial.y <= 20);
    assert.ok(first.initial.scale >= 0.95 && first.initial.scale < 1);
  }
  assert.deepEqual(first.animate, { opacity: 1, y: 0, scale: 1 });
  assert.deepEqual(first.viewport, DASHBOARD_PANEL_VIEWPORT_OPTIONS);
  assert.equal(first.viewport.once, true);
  assert.equal(first.transition.duration, DASHBOARD_PANEL_ENTRANCE_DURATION);
  assert.ok(third.transition.delay > first.transition.delay);

  const reduced = getDashboardPanelEntranceMotionProps(3, true);
  assert.equal(reduced.initial, false);
  assert.deepEqual(reduced.animate, { opacity: 1, y: 0, scale: 1 });
  assert.equal(reduced.transition.duration, 0);
  assert.equal(reduced.transition.delay, 0);
});

test('getDashboardBarMotionProps and getDashboardRingMotionProps animate cleanly and respect reduced motion', () => {
  const bar0 = getDashboardBarMotionProps(0, false);
  const bar2 = getDashboardBarMotionProps(2, false);
  assert.deepEqual(bar0.initial, { scaleX: 0 });
  assert.deepEqual(bar0.animate, { scaleX: 1 });
  assert.equal(bar0.transition.duration, DASHBOARD_CHART_BAR_DURATION);
  assert.ok(bar2.transition.delay - bar0.transition.delay >= DASHBOARD_CHART_BAR_STAGGER);

  const barReduced = getDashboardBarMotionProps(3, true);
  assert.equal(barReduced.initial, false);
  assert.equal(barReduced.transition.duration, 0);

  const ring = getDashboardRingMotionProps(276, 69, false);
  assert.deepEqual(ring.initial, { strokeDashoffset: 276 });
  assert.deepEqual(ring.animate, { strokeDashoffset: 69 });
  assert.equal(ring.transition.duration, DASHBOARD_RING_DURATION);

  const ringReduced = getDashboardRingMotionProps(276, 69, true);
  assert.equal(ringReduced.initial, false);
  assert.deepEqual(ringReduced.animate, { strokeDashoffset: 69 });
  assert.equal(ringReduced.transition.duration, 0);
});

