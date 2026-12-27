import { useState } from 'react';
import { useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { haptics } from '@/lib/haptics';

/**
 * Reading a chart of even columns with a finger: drag across it and `focused` is the column under
 * you, back to `null` as you lift.
 *
 * The lifetime chart's own rules: a drag has to be sideways to count, so the page still scrolls
 * through it, and each column crossed is felt once. A tap goes to `onPick` where a column opens
 * something; without one it parks the reading there until the same column is tapped again.
 */
export function useColumnScrub({
  count,
  left,
  column,
  onPick,
}: {
  /** The columns that can be read, from the first. */
  count: number;
  left: number;
  column: number;
  onPick?: (index: number) => void;
}) {
  const [focused, setFocused] = useState<number | null>(null);
  const last = useSharedValue(-1);

  const show = (index: number) => {
    haptics.selection();
    setFocused(index);
  };
  const tap = (index: number) => {
    haptics.selection();
    if (onPick) onPick(index);
    else setFocused((held) => (held === index ? null : index));
  };
  const at = (x: number) => {
    'worklet';
    return Math.min(count - 1, Math.max(0, Math.floor((x - left) / column)));
  };
  const move = (x: number) => {
    'worklet';
    const index = at(x);
    if (index < 0 || last.get() === index) return;
    last.set(index);
    scheduleOnRN(show, index);
  };

  const scrub = usePanGesture({
    activeOffsetX: [-12, 12],
    failOffsetY: [-12, 12],
    onActivate: (e) => move(e.x),
    onUpdate: (e) => move(e.x),
    // Not `onFinalize`: that also runs when a plain tap fails the pan (see the lifetime chart).
    onDeactivate: () => {
      last.set(-1);
      scheduleOnRN(setFocused, null);
    },
  });
  const pick = useTapGesture({
    maxDistance: 8,
    onActivate: (e) => {
      if (count > 0) scheduleOnRN(tap, at(e.x));
    },
  });

  /** The screen reader's way along the columns, from the newest. */
  const step = (by: -1 | 1) => {
    const next = focused === null ? count - 1 : focused + by;
    if (next < 0 || next >= count) return;
    show(next);
  };

  return { focused, step, gesture: useCompetingGestures(scrub, pick) };
}
