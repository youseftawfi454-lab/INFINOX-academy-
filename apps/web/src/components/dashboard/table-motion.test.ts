import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TABLE_BODY_DELAY_CHILDREN,
  TABLE_CONTAINER_DURATION,
  TABLE_EASE,
  TABLE_EXIT_DURATION,
  TABLE_EXIT_EASE,
  TABLE_FILTER_DURATION,
  TABLE_FILTER_EXIT_DURATION,
  TABLE_FILTER_LAYOUT_SPRING,
  TABLE_FILTER_STAGGER_STEP,
  TABLE_MAX_FILTER_STAGGER_INDEX,
  TABLE_MAX_STAGGER_INDEX,
  TABLE_ROW_DURATION,
  TABLE_ROW_STAGGER_STEP,
  TABLE_ROW_TRANSITION_SPRING,
  classifyTableTransition,
  getTableBodyVariants,
  getTableContainerMotionProps,
  getTableEmptyStateMotionProps,
  getTableMobileCardMotionProps,
  getTableMobileCardTransitionProps,
  getTableRowDelay,
  getTableRowLayoutTransition,
  getTableRowMotionProps,
  getTableRowTransitionProps,
  getTableSortChevronRotation,
  getTableSortLayoutTransition,
  getTableUpdatingBarMotionProps,
  sortTableRows,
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
  assert.deepEqual(getTableSortLayoutTransition(false), TABLE_ROW_TRANSITION_SPRING);
});

test('classifyTableTransition distinguishes initial, unchanged, sort reorder, and filter updates', () => {
  assert.equal(classifyTableTransition(null, ['a', 'b']), 'initial');
  assert.equal(classifyTableTransition(['a', 'b'], ['a', 'b']), 'none');
  assert.equal(classifyTableTransition(['a', 'b', 'c'], ['c', 'a', 'b']), 'sort');
  assert.equal(classifyTableTransition(['a', 'b', 'c'], ['a', 'c']), 'filter');
  assert.equal(classifyTableTransition(['a', 'b'], ['a', 'c']), 'filter');
});

test('getTableRowTransitionProps and mobile card transition props adapt speed for filter vs sort', () => {
  const sortRow = getTableRowTransitionProps(5, 'sort', false);
  assert.equal(sortRow.initial, false);
  assert.equal(sortRow.transition.delay, 0);

  const filterRow = getTableRowTransitionProps(2, 'filter', false);
  assert.deepEqual(filterRow.initial, { opacity: 0, y: 6 });
  assert.equal(filterRow.transition.duration, TABLE_FILTER_DURATION);
  assert.equal(filterRow.exit.transition.duration, TABLE_FILTER_EXIT_DURATION);
  assert.ok(
    Math.abs(filterRow.transition.delay - 2 * TABLE_FILTER_STAGGER_STEP) < 1e-9,
  );
  assert.equal(
    getTableRowTransitionProps(TABLE_MAX_FILTER_STAGGER_INDEX, 'filter', false).transition.delay,
    getTableRowTransitionProps(50, 'filter', false).transition.delay,
  );

  const filterCard = getTableMobileCardTransitionProps(1, 'filter', false);
  assert.deepEqual(filterCard.initial, { opacity: 0, y: 8 });
  assert.equal(filterCard.transition.duration, TABLE_FILTER_DURATION);
  assert.equal(getTableMobileCardTransitionProps(1, 'sort', false).initial, false);

  assert.equal(getTableSortChevronRotation('asc'), 0);
  assert.equal(getTableSortChevronRotation(null), 0);
  assert.equal(getTableSortChevronRotation('desc'), 180);

  const pulse = getTableUpdatingBarMotionProps(false);
  assert.deepEqual(pulse.initial, { opacity: 0, x: '-100%' });
  assert.deepEqual(pulse.animate.x, ['-100%', '100%']);
});

test('sortTableRows performs stable, null-last, numeric and locale-aware sorting', () => {
  const rows = [
    { id: '1', name: 'Item 10', score: 20 },
    { id: '2', name: 'Item 2', score: null },
    { id: '3', name: 'Item 1', score: 50 },
    { id: '4', name: 'Item 2', score: 20 },
  ];

  assert.deepEqual(
    sortTableRows(rows, (r) => r.score, 'asc').map((r) => r.id),
    ['1', '4', '3', '2'],
  );
  assert.deepEqual(
    sortTableRows(rows, (r) => r.score, 'desc').map((r) => r.id),
    ['3', '1', '4', '2'],
  );
  assert.deepEqual(
    sortTableRows(rows, (r) => r.name, 'asc').map((r) => r.id),
    ['3', '2', '4', '1'],
  );
});

test('prefers-reduced-motion disables initial offsets, exits, stagger delays, and layout springs across all table helpers', () => {
  const container = getTableContainerMotionProps(true);
  const empty = getTableEmptyStateMotionProps(true);
  const row = getTableRowMotionProps(6, true);
  const card = getTableMobileCardMotionProps(6, true);
  const filterRow = getTableRowTransitionProps(6, 'filter', true);
  const sortRow = getTableRowTransitionProps(6, 'sort', true);
  const filterCard = getTableMobileCardTransitionProps(6, 'filter', true);

  for (const preset of [container, empty, row, card, filterRow, sortRow, filterCard]) {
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
  assert.deepEqual(getTableSortLayoutTransition(true), { duration: 0 });
  assert.equal(getTableUpdatingBarMotionProps(true).transition.duration, 0);
});
