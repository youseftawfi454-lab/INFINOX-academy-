import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TABLE_CONTAINER_DURATION,
  TABLE_EASE,
  TABLE_MAX_STAGGER_INDEX,
  TABLE_ROW_DURATION,
  TABLE_ROW_STAGGER_STEP,
  getTableContainerMotionProps,
  getTableMobileCardMotionProps,
  getTableRowDelay,
  getTableRowMotionProps,
} from './table-motion';

test('getTableRowDelay computes monotonic bounded stagger delays', () => {
  assert.equal(getTableRowDelay(-3), 0);
  assert.equal(getTableRowDelay(0), 0);
  assert.ok(Math.abs(getTableRowDelay(1) - TABLE_ROW_STAGGER_STEP) < 1e-9);
  assert.ok(Math.abs(getTableRowDelay(5) - 5 * TABLE_ROW_STAGGER_STEP) < 1e-9);
  // Clamped at TABLE_MAX_STAGGER_INDEX so long tables never stall entry
  assert.equal(getTableRowDelay(TABLE_MAX_STAGGER_INDEX), getTableRowDelay(100));
});

test('getTableContainerMotionProps uses compositor-only properties and smooth settling curve', () => {
  const container = getTableContainerMotionProps(false);
  assert.deepEqual(container.initial, { opacity: 0, y: 8 });
  assert.deepEqual(container.animate, { opacity: 1, y: 0 });
  assert.equal(container.transition.duration, TABLE_CONTAINER_DURATION);
  assert.equal(container.transition.delay, 0);
  assert.deepEqual(container.transition.ease, TABLE_EASE);
});

test('getTableRowMotionProps and getTableMobileCardMotionProps stagger smoothly and stay under latency budget', () => {
  const row0 = getTableRowMotionProps(0, false);
  const row3 = getTableRowMotionProps(3, false);
  assert.deepEqual(row0.initial, { opacity: 0, y: 8 });
  assert.deepEqual(row0.animate, { opacity: 1, y: 0 });
  assert.equal(row0.transition.duration, TABLE_ROW_DURATION);
  assert.ok(row3.transition.delay > row0.transition.delay);

  const card2 = getTableMobileCardMotionProps(2, false);
  assert.deepEqual(card2.initial, { opacity: 0, y: 10 });
  assert.deepEqual(card2.animate, { opacity: 1, y: 0 });
  assert.equal(card2.transition.delay, getTableRowDelay(2));
});

test('prefers-reduced-motion disables initial offsets and stagger delays across all table helpers', () => {
  const container = getTableContainerMotionProps(true);
  const row = getTableRowMotionProps(6, true);
  const card = getTableMobileCardMotionProps(6, true);

  for (const preset of [container, row, card]) {
    assert.equal(preset.initial, false);
    assert.deepEqual(preset.animate, { opacity: 1, y: 0 });
    assert.equal(preset.transition.duration, 0);
    assert.equal(preset.transition.delay, 0);
  }
});
