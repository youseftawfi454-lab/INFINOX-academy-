import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MODAL_BACKDROP_DURATION,
  MODAL_EASE,
  MODAL_EXIT_EASE,
  MODAL_PANEL_DURATION,
  MODAL_PANEL_EXIT_DURATION,
  getModalBackdropMotionProps,
  getModalPanelMotionProps,
} from './modal-motion';

test('modal backdrop motion fades cleanly and disables under reduced motion', () => {
  const active = getModalBackdropMotionProps(false);
  assert.deepEqual(active.initial, { opacity: 0 });
  assert.deepEqual(active.animate, { opacity: 1 });
  assert.equal(active.exit.opacity, 0);
  assert.equal(active.transition.duration, MODAL_BACKDROP_DURATION);
  assert.deepEqual(active.transition.ease, MODAL_EASE);
  assert.equal(active.exit.transition?.duration, MODAL_PANEL_EXIT_DURATION);
  assert.deepEqual(active.exit.transition?.ease, MODAL_EXIT_EASE);

  const reduced = getModalBackdropMotionProps(true);
  assert.equal(reduced.initial, false);
  assert.deepEqual(reduced.animate, { opacity: 1 });
  assert.equal(reduced.transition.duration, 0);
  assert.equal(reduced.exit.transition?.duration, 0);
});

test('modal panel motion uses subtle compositor-only fade, scale, and lift', () => {
  const active = getModalPanelMotionProps(false);
  assert.notEqual(active.initial, false);
  if (active.initial !== false) {
    assert.equal(active.initial.opacity, 0);
    assert.ok(active.initial.scale >= 0.94 && active.initial.scale < 1);
    assert.ok(active.initial.y > 0 && active.initial.y <= 16);
  }
  assert.deepEqual(active.animate, { opacity: 1, scale: 1, y: 0 });
  assert.equal(active.exit.opacity, 0);
  assert.ok(active.exit.scale >= 0.95 && active.exit.scale < 1);
  assert.equal(active.transition.duration, MODAL_PANEL_DURATION);
  assert.deepEqual(active.transition.ease, MODAL_EASE);

  const reduced = getModalPanelMotionProps(true);
  assert.equal(reduced.initial, false);
  assert.deepEqual(reduced.animate, { opacity: 1, scale: 1, y: 0 });
  assert.equal(reduced.exit.scale, 1);
  assert.equal(reduced.exit.y, 0);
  assert.equal(reduced.transition.duration, 0);
  assert.equal(reduced.exit.transition?.duration, 0);
});
