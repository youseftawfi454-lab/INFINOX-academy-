import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAYER_AUTO_HIDE_MS,
  PLAYER_CONTROLS_DURATION,
  PLAYER_EASE,
  PLAYER_EXIT_EASE,
  PLAYER_FRAME_DURATION,
  PLAYER_OVERLAY_DURATION,
  PLAYER_POPOVER_DURATION,
  clampSeekTime,
  formatVideoClock,
  getBufferedPercentFromRanges,
  getPlayerCenterCueMotionProps,
  getPlayerControlsBarMotionProps,
  getPlayerDrawerMotionProps,
  getPlayerFrameEntranceProps,
  getPlayerOverlayMotionProps,
  getPlayerPopoverMotionProps,
  getProgressPercent,
} from './player-motion';

test('player frame entrance uses smooth fade and lift, disabled under reduced motion', () => {
  const active = getPlayerFrameEntranceProps(false);
  assert.deepEqual(active.initial, { opacity: 0, y: 10, scale: 0.99 });
  assert.deepEqual(active.animate, { opacity: 1, y: 0, scale: 1 });
  assert.equal(active.transition.duration, PLAYER_FRAME_DURATION);
  assert.deepEqual(active.transition.ease, PLAYER_EASE);

  const reduced = getPlayerFrameEntranceProps(true);
  assert.equal(reduced.initial, false);
  assert.deepEqual(reduced.animate, { opacity: 1, y: 0, scale: 1 });
  assert.equal(reduced.transition.duration, 0);
});

test('controls bar motion fades smoothly in opposite vertical directions for top and bottom bars', () => {
  const bottomHidden = getPlayerControlsBarMotionProps(false, 'bottom', false);
  assert.deepEqual(bottomHidden.animate, { opacity: 0, y: 8 });
  assert.deepEqual(bottomHidden.transition.ease, PLAYER_EXIT_EASE);
  assert.equal(bottomHidden.transition.duration, PLAYER_CONTROLS_DURATION);

  const topHidden = getPlayerControlsBarMotionProps(false, 'top', false);
  assert.deepEqual(topHidden.animate, { opacity: 0, y: -8 });

  const shown = getPlayerControlsBarMotionProps(true, 'bottom', false);
  assert.deepEqual(shown.animate, { opacity: 1, y: 0 });
  assert.deepEqual(shown.transition.ease, PLAYER_EASE);

  const reduced = getPlayerControlsBarMotionProps(false, 'bottom', true);
  assert.deepEqual(reduced.animate, { opacity: 0, y: 0 });
  assert.equal(reduced.transition.duration, 0);
});

test('overlay, popover, drawer, and center cue presets honor reduced motion', () => {
  assert.equal(getPlayerOverlayMotionProps(false).transition.duration, PLAYER_OVERLAY_DURATION);
  assert.equal(getPlayerOverlayMotionProps(true).transition.duration, 0);

  assert.equal(getPlayerPopoverMotionProps(false).transition.duration, PLAYER_POPOVER_DURATION);
  assert.equal(getPlayerPopoverMotionProps(true).initial, false);
  assert.equal(getPlayerPopoverMotionProps(true).exit.transition.duration, 0);

  assert.deepEqual(getPlayerDrawerMotionProps(false).initial, { opacity: 0, y: 10 });
  assert.equal(getPlayerDrawerMotionProps(true).transition.duration, 0);

  const cue = getPlayerCenterCueMotionProps(false);
  assert.deepEqual(cue.animate, { opacity: 1, scale: 1 });
  assert.ok(cue.exit.scale > 1);
  assert.equal(getPlayerCenterCueMotionProps(true).exit.scale, 1);
  assert.ok(PLAYER_AUTO_HIDE_MS >= 2000 && PLAYER_AUTO_HIDE_MS <= 5000);
});

test('clock, progress, seek clamping, and buffered range math handle edge cases safely', () => {
  assert.equal(formatVideoClock(0), '00:00');
  assert.equal(formatVideoClock(125), '02:05');
  assert.equal(formatVideoClock(3723), '1:02:03');
  assert.equal(formatVideoClock(-5), '00:00');
  assert.equal(formatVideoClock(Number.NaN), '00:00');

  assert.equal(getProgressPercent(30, 120), 25);
  assert.equal(getProgressPercent(200, 100), 100);
  assert.equal(getProgressPercent(-10, 100), 0);
  assert.equal(getProgressPercent(10, 0), 0);

  assert.equal(clampSeekTime(-10, 120), 0);
  assert.equal(clampSeekTime(45, 120), 45);
  assert.equal(clampSeekTime(150, 120), 120);
  assert.equal(clampSeekTime(10, 0), 0);

  assert.equal(
    getBufferedPercentFromRanges(
      [
        { start: 0, end: 40 },
        { start: 60, end: 90 },
      ],
      15,
      100,
    ),
    40,
  );
  assert.equal(getBufferedPercentFromRanges([{ start: 0, end: 75 }], 70, 100), 75);
  assert.equal(getBufferedPercentFromRanges([], 0, 100), 0);
});
