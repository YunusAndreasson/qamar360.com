import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { AppIcon } from '@/components/app-icon';
import { Surface } from '@/components/surface';
import { ThemedText } from '@/components/themed-text';
import { ListPressDelay } from '@/constants/motion';
import { RowLeadingSlot, Spacing, UnitRow } from '@/constants/theme';
import { useMinuteTick } from '@/hooks/use-minute-tick';
import { useOnStage } from '@/hooks/use-on-stage';
import { useTheme } from '@/hooks/use-theme';
import { canBeSeen, crescentTonight, crescentWatch, eveningDate, openingEvening, tonightISO, tonightLine } from '@/lib/crescent-watch';
import { deviceLocation } from '@/lib/geo';
import { moonPhasePath } from '@/lib/moon';

const GLYPH = 24;
/** Only the lit edge, leaning the way a young moon leans: with the dark disc drawn, a light page shows
 *  a nearly full moon. */
const YOUNG_MOON = moonPhasePath(GLYPH / 2, GLYPH / 2, GLYPH / 2 - 1, 0.16, true);
const LEAN = `rotate(45 ${GLYPH / 2} ${GLYPH / 2})`;

/**
 * Tonight's invitation on the day: shown on the one or two evenings a month when there is a new moon
 * to find, from morning until it goes down. Nothing on any other day.
 */
export function CrescentTonight({ today, style }: { today: string; style?: StyleProp<ViewStyle> }) {
  const now = useMinuteTick(useOnStage());
  const { lat, lon } = deviceLocation();
  const tonight = crescentTonight(today, now, lat, lon);
  if (!tonight) return null;
  return (
    <CrescentRow
      title={`Look for ${tonight.monthName}’s crescent`}
      detail={tonightLine(tonight.sighting)}
      style={style}
    />
  );
}

/** The way in on every other day, under the month: the next evening worth going out. */
export function NextCrescent({ today }: { today: string }) {
  const now = useMinuteTick(useOnStage());
  const { lat, lon } = deviceLocation();
  const watch = crescentWatch(today, now, lat, lon);
  const evening = watch?.evenings[openingEvening(watch, today, now)];
  if (!watch || !evening) return null;
  return (
    <CrescentRow
      title={`${watch.monthName}’s crescent`}
      detail={
        canBeSeen(evening)
          ? `${evening.iso === tonightISO(watch, today, now) ? 'Tonight' : eveningDate(evening.iso)}: when and where to look`
          : 'Too faint or too low to find this time'
      }
    />
  );
}

function CrescentRow({ title, detail, style }: { title: string; detail: string; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const router = useRouter();
  return (
    <Surface style={style}>
      {/* `Pressable`, not gesture-handler's: inside a Surface that one never fires (disclosure-row.tsx). */}
      <Pressable
        onPress={() => router.navigate('/habits/crescent')}
        unstable_pressDelay={ListPressDelay}
        android_ripple={{ color: theme.backgroundSelected }}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${detail}`}
        style={({ pressed }) => [UnitRow, styles.row, pressed && { backgroundColor: theme.backgroundSelected }]}>
        <View style={RowLeadingSlot}>
          <Svg width={GLYPH} height={GLYPH}>
            <Path d={YOUNG_MOON} transform={LEAN} fill={theme.complete} />
          </Svg>
        </View>
        <View style={styles.text}>
          <ThemedText type="rowTitle">{title}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {detail}
          </ThemedText>
        </View>
        <AppIcon name="chevronRight" size={16} color={theme.textSecondary} />
      </Pressable>
    </Surface>
  );
}

const styles = StyleSheet.create({
  row: { gap: Spacing.three, paddingRight: Spacing.three },
  text: { flex: 1, gap: Spacing.half },
});
