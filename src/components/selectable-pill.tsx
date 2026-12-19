import { Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { PressableScale } from '@/components/pressable-scale';
import { ThemedText } from '@/components/themed-text';
import { Duration } from '@/constants/motion';
import { DenseLabelScale, Radius, Spacing, type Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = Omit<PressableProps, 'style' | 'children'> & {
  /** Visual on/off state. Drives the fill, border and label colour. */
  selected: boolean;
  label: string;
  /** Label typography variant. Defaults to `smallBold`. */
  textType?: keyof typeof Typography;
  /** Shape/size override (e.g. a fixed-size grid cell or a flex segment). */
  style?: StyleProp<ViewStyle>;
  /**
   * Render as a plain `Pressable` (ripple only) instead of the Reanimated `PressableScale`.
   * Use for pills that sit in a screen with a native-stack transition — e.g. the pinned Discover
   * filter chips: a Reanimated view there is hoisted into react-native-screens' transition overlay
   * and "flies" over the header on push/pop. A plain Pressable stays put. (Scale press feedback is
   * dropped; the ripple + selected fill still give touch feedback.)
   */
  noScale?: boolean;
};

const AnimatedLabel = Animated.createAnimatedComponent(ThemedText);

/**
 * The app's one selectable chip/pill. Selected reads as *lit*, not blocked-in: a tonal `accentSubtle`
 * wash with an `accent` outline and `accent` label — the Linear/Notion treatment — instead of a
 * saturated solid-accent fill (which made a field of chosen days read as a wall of bright blocks).
 * Owns only the colour recipe + feedback; pass `style` for the specific shape (a weekday circle, a
 * grid cell, a flex segment, a filter chip).
 *
 * On the scaled path the change of state is a short cross-fade (Reanimated's CSS transitions on the
 * fill, the outline and the ink together), so a day toggled on lights rather than switches. The
 * `noScale` path has no animated view to carry one and keeps the instant change.
 */
export function SelectablePill({ selected, label, textType = 'smallBold', style, noScale, ...props }: Props) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const fade = reduceMotion ? 0 : Duration.fast;
  const pillStyle = [
    styles.pill,
    { backgroundColor: selected ? theme.accentSubtle : theme.backgroundElement, borderColor: selected ? theme.accent : theme.border },
    style,
  ];
  // Every call site gives the pill a fixed shape — a 40pt weekday circle, a grid cell, a flex
  // segment — so the label has a box it must stay inside. Capped at `DenseLabelScale` and clamped
  // to one line for the same reason `Segmented`'s is: a three-letter weekday at 200% text would
  // otherwise wrap out of a circle it can't grow.
  const text = {
    type: textType,
    numberOfLines: 1,
    maxFontSizeMultiplier: DenseLabelScale,
  } as const;
  const ink = { color: selected ? theme.accent : theme.textSecondary };

  return noScale ? (
    <Pressable android_ripple={{ color: theme.backgroundSelected }} style={pillStyle} {...props}>
      <ThemedText {...text} style={ink}>
        {label}
      </ThemedText>
    </Pressable>
  ) : (
    <PressableScale
      android_ripple={{ color: theme.backgroundSelected }}
      style={[pillStyle, { transitionProperty: ['backgroundColor', 'borderColor'], transitionDuration: fade }]}
      {...props}>
      <AnimatedLabel {...text} style={[ink, { transitionProperty: 'color', transitionDuration: fade }]}>
        {label}
      </AnimatedLabel>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.control,
    // iOS's continuous corner, matching Surface; Android ignores it.
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
