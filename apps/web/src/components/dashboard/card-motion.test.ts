import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DASHBOARD_CARD_HOVER_SHADOW,
  DASHBOARD_CARD_REST_SHADOW,
  DASHBOARD_CARD_SPRING,
  DASHBOARD_CHART_HOVER_SHADOW,
  getDashboardCardHoverAnimation,
  getDashboardCardTapAnimation,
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
