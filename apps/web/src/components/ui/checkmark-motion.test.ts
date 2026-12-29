import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHECKMARK_DRAW_EASE,
  CHECKMARK_PULSE_DURATION,
  CHECKMARK_RING_DURATION,
  CHECKMARK_SPRING,
  CHECKMARK_TICK_DELAY,
  CHECKMARK_TICK_DURATION,
  getCheckmarkCircleMotionProps,
  getCheckmarkContainerMotionProps,
  getCheckmarkPathMotionProps,
  getCheckmarkPulseMotionProps,
} from './checkmark-motion';

test('checkmark spring config uses snappy physics', () => {
  assert.equal(CHECKMARK_SPRING.type, 'spring');
  assert.ok(CHECKMARK_SPRING.stiffness >= 350);
  assert.ok(CHECKMARK_SPRING.damping >= 18);
  assert.ok(CHECKMARK_SPRING.mass > 0 && CHECKMARK_SPRING.mass <= 1);
});

test('container pops in when completed and disables motion under reduced motion', () => {
  const done = getCheckmarkContainerMotionProps(true, false);
  assert.notEqual(done.initial, false);
  if (done.initial !== false) {
    assert.equal(done.initial.opacity, 0);
    assert.ok(done.initial.scale < 1 && done.initial.scale >= 0.5);
  }
  assert.deepEqual(done.animate, { opacity: 1, scale: 1 });
  assert.deepEqual(done.transition, CHECKMARK_SPRING);

  const reduced = getCheckmarkContainerMotionProps(true, true);
  assert.equal(reduced.initial, false);
  assert.deepEqual(reduced.animate, { opacity: 1, scale: 1 });
  assert.deepEqual(reduced.transition, { duration: 0 });
});

test('circle and tick strokes draw sequentially when completed', () => {
  const circle = getCheckmarkCircleMotionProps(true, false);
  const tick = getCheckmarkPathMotionProps(true, false);

  assert.deepEqual(circle.initial, { pathLength: 0, opacity: 0.4 });
  assert.deepEqual(circle.animate, { pathLength: 1, opacity: 1 });
  assert.equal(circle.transition.duration, CHECKMARK_RING_DURATION);
  assert.equal(circle.transition.delay, 0);
  assert.deepEqual(circle.transition.ease, CHECKMARK_DRAW_EASE);

  assert.deepEqual(tick.initial, { pathLength: 0, opacity: 0 });
  assert.deepEqual(tick.animate, { pathLength: 1, opacity: 1 });
  assert.equal(tick.transition.duration, CHECKMARK_TICK_DURATION);
  assert.equal(tick.transition.delay, CHECKMARK_TICK_DELAY);
  assert.ok(tick.transition.delay > 0);
  assert.ok(tick.transition.delay < circle.transition.duration);
});

test('circle and tick skip stroke animation when incomplete or reduced motion', () => {
  assert.equal(getCheckmarkCircleMotionProps(false, false).initial, false);
  assert.equal(getCheckmarkPathMotionProps(false, false).initial, false);
  assert.equal(getCheckmarkCircleMotionProps(true, true).initial, false);
  assert.equal(getCheckmarkPathMotionProps(true, true).initial, false);
});

test('pulse ring expands and fades out, disabled under reduced motion', () => {
  const pulse = getCheckmarkPulseMotionProps(false);
  assert.ok(pulse);
  assert.ok(pulse.animate.scale > pulse.initial.scale);
  assert.equal(pulse.animate.opacity, 0);
  assert.equal(pulse.transition.duration, CHECKMARK_PULSE_DURATION);
  assert.equal(getCheckmarkPulseMotionProps(true), undefined);
});
