import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PORTAL_VIEW_ENTER_DURATION,
  PORTAL_VIEW_ENTER_OFFSET_PX,
  TAB_ENTER_DURATION,
  TAB_EXIT_DURATION,
  TAB_INDICATOR_SPRING,
  VIEW_EASE,
  VIEW_ENTER_DURATION,
  VIEW_ENTER_OFFSET_PX,
  VIEW_EXIT_DURATION,
  VIEW_EXIT_EASE,
  VIEW_EXIT_OFFSET_PX,
  getTabIndicatorTransition,
  getTabPanelTransitionProps,
  getViewTransitionProps,
  normalizeRouteKey,
  shouldAnimateViewChange,
} from './view-transition-motion';

test('normalizeRouteKey strips query strings, hashes, and trailing slashes', () => {
  assert.equal(normalizeRouteKey('/ar/courses/'), '/ar/courses');
  assert.equal(normalizeRouteKey('/ar/courses?level=01#top'), '/ar/courses');
  assert.equal(normalizeRouteKey('/'), '/');
  assert.equal(normalizeRouteKey('///'), '/');
  assert.equal(normalizeRouteKey(null), '/');
});

test('shouldAnimateViewChange skips initial SSR route and animates subsequent navigations', () => {
  // Initial load on same route: no hidden opacity flash
  assert.equal(shouldAnimateViewChange('/ar/courses', '/ar/courses', false, false), false);
  assert.equal(shouldAnimateViewChange('/ar/courses/', '/ar/courses?page=2', false, false), false);

  // Client-side navigation to a new route
  assert.equal(shouldAnimateViewChange('/ar/courses', '/ar/library', false, false), true);

  // Returning to the initial route after navigating away
  assert.equal(shouldAnimateViewChange('/ar/courses', '/ar/courses', true, false), true);

  // Respects prefers-reduced-motion unconditionally
  assert.equal(shouldAnimateViewChange('/ar/courses', '/ar/library', true, true), false);
});

test('getViewTransitionProps returns crisp compositor-only presets for public and portal views', () => {
  const pub = getViewTransitionProps('public', false);
  assert.deepEqual(pub.initial, { opacity: 0, y: VIEW_ENTER_OFFSET_PX });
  assert.deepEqual(pub.animate, { opacity: 1, y: 0 });
  assert.deepEqual(pub.exit, {
    opacity: 0,
    y: VIEW_EXIT_OFFSET_PX,
    transition: { duration: VIEW_EXIT_DURATION, ease: VIEW_EXIT_EASE },
  });
  assert.deepEqual(pub.transition, { duration: VIEW_ENTER_DURATION, ease: VIEW_EASE });

  const portal = getViewTransitionProps('portal', false);
  assert.deepEqual(portal.initial, { opacity: 0, y: PORTAL_VIEW_ENTER_OFFSET_PX });
  assert.equal(portal.transition.duration, PORTAL_VIEW_ENTER_DURATION);
  assert.ok(portal.transition.duration <= pub.transition.duration);
});

test('getTabPanelTransitionProps and getTabIndicatorTransition stay fast and fluid', () => {
  const tab = getTabPanelTransitionProps(false);
  assert.deepEqual(tab.initial, { opacity: 0, y: PORTAL_VIEW_ENTER_OFFSET_PX });
  assert.deepEqual(tab.animate, { opacity: 1, y: 0 });
  assert.equal(tab.transition.duration, TAB_ENTER_DURATION);
  assert.equal(tab.exit.transition.duration, TAB_EXIT_DURATION);
  assert.deepEqual(getTabIndicatorTransition(false), TAB_INDICATOR_SPRING);
});

test('prefers-reduced-motion disables view offsets, exit slides, and indicator springs', () => {
  const presets = [
    getViewTransitionProps('public', true),
    getViewTransitionProps('portal', true),
    getTabPanelTransitionProps(true),
  ];

  for (const preset of presets) {
    assert.equal(preset.initial, false);
    assert.deepEqual(preset.animate, { opacity: 1, y: 0 });
    assert.deepEqual(preset.exit, { opacity: 0, y: 0, transition: { duration: 0 } });
    assert.deepEqual(preset.transition, { duration: 0 });
  }

  assert.deepEqual(getTabIndicatorTransition(true), { duration: 0 });
});
