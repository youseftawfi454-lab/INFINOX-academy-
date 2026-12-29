import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TABLE_BODY_DELAY_CHILDREN,
  TABLE_CONTAINER_DURATION,
  TABLE_EASE,
  TABLE_EXIT_DURATION,
  TABLE_EXIT_EASE,
  TABLE_FILTER_LAYOUT_SPRING,
  TABLE_MAX_STAGGER_INDEX,
  TABLE_ROW_DURATION,
  TABLE_ROW_STAGGER_STEP,
  getTableBodyVariants,
  getTableContainerMotionProps,
  getTableEmptyStateMotionProps,
  getTableMobileCardMotionProps,
  getTableRowDelay,
  getTableRowLayoutTransition,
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
  assert.deepEqual(container.exit, {
    opacity: 0,
    y: -6,
    transition: { duration: TABLE_EXIT_DURATION, ease: TABLE_EXIT_EASE },
  });
});

test('getTableRowMotionProps and getTableMobileCardMotionProps stagger smoothly and include crisp exit transitions', () => {
  const row0 = getTableRowMotionProps(0, false);
  const row3 = getTableRowMotionProps(3, false);
  assert.deepEqual(row0.initial, { opacity: 0, y: 8 });
  assert.deepEqual(row0.animate, { opacity: 1, y: 0 });
  assert.equal(row0.transition.duration, TABLE_ROW_DURATION);
  assert.ok(row3.transition.delay > row0.transition.delay);
  assert.deepEqual(row0.exit, {
    opacity: 0,
    y: -4,
    transition: { duration: TABLE_EXIT_DURATION, ease: TABLE_EXIT_EASE },
  });

  const card2 = getTableMobileCardMotionProps(2, false);
  assert.deepEqual(card2.initial, { opacity: 0, y: 10 });
  assert.deepEqual(card2.animate, { opacity: 1, y: 0 });
  assert.equal(card2.transition.delay, getTableRowDelay(2));
  assert.deepEqual(card2.exit, {
    opacity: 0,
    y: -6,
    transition: { duration: TABLE_EXIT_DURATION, ease: TABLE_EXIT_EASE },
  });
});

test('getTableBodyVariants, getTableEmptyStateMotionProps, and getTableRowLayoutTransition support filtering reflow', () => {
  const variants = getTableBodyVariants(false);
  assert.deepEqual(variants.hidden, {});
  assert.deepEqual(variants.visible.transition, {
    staggerChildren: TABLE_ROW_STAGGER_STEP,
    delayChildren: TABLE_BODY_DELAY_CHILDREN,
  });

  const empty = getTableEmptyStateMotionProps(false);
  assert.deepEqual(empty.initial, { opacity: 0, y: 6 });
  assert.deepEqual(empty.animate, { opacity: 1, y: 0 });
  assert.equal(empty.exit.opacity, 0);
  assert.equal(empty.exit.y, -6);

  const layout = getTableRowLayoutTransition(false);
  assert.deepEqual(layout, TABLE_FILTER_LAYOUT_SPRING);
});

test('prefers-reduced-motion disables initial offsets, exits, stagger delays, and layout springs across all table helpers', () => {
  const container = getTableContainerMotionProps(true);
  const empty = getTableEmptyStateMotionProps(true);
  const row = getTableRowMotionProps(6, true);
  const card = getTableMobileCardMotionProps(6, true);

  for (const preset of [container, empty, row, card]) {
    assert.equal(preset.initial, false);
    assert.deepEqual(preset.animate, { opacity: 1, y: 0 });
    assert.deepEqual(preset.exit, { opacity: 0, y: 0, transition: { duration: 0 } });
    assert.equal(preset.transition.duration, 0);
    assert.equal(preset.transition.delay, 0);
  }

  const variants = getTableBodyVariants(true);
  assert.deepEqual(variants.visible.transition, {
    staggerChildren: 0,
    delayChildren: 0,
  });

  assert.deepEqual(getTableRowLayoutTransition(true), { duration: 0 });
});
