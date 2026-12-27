import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppIcon } from '@/components/app-icon';
import { ThemedText } from '@/components/themed-text';
import { ListPressDelay } from '@/constants/motion';
import { Pressed, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Answer } from '@/lib/health-verdict';

import type { ReactNode } from 'react';

/** Text this large needs the whole line for the word, so the drawing goes under it. */
const LARGE_TEXT = 1.3;

/**
 * One of the Health tab's three questions with its answer: the word first and largest, the reader's
 * own days beside it, then the figure it rests on. Every word is in the same ink, so none of them
 * reads as an alarm.
 */
export function HealthAnswer({
  question,
  over,
  answer,
  mark,
  onPress,
}: {
  question: string;
  over: string;
  answer: Answer;
  /** The days it rests on, drawn small. */
  mark?: ReactNode;
  onPress: () => void;
}) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const word = answer.word ?? 'No readings yet';
  // An alert has a date of its own, and no days to show for it.
  const dated = answer.settled && !answer.alert;
  const drawing = answer.alert ? null : mark;
  const under = fontScale > LARGE_TEXT;
  return (
    <Pressable
      onPress={onPress}
      unstable_pressDelay={ListPressDelay}
      accessibilityRole="button"
      accessibilityLabel={`${question}: ${word}. ${answer.reason}${dated ? ` ${over}.` : ''}`}
      accessibilityHint="Shows what it rests on"
      style={({ pressed }) => [styles.answer, pressed && { opacity: Pressed.dim }]}>
      <View style={styles.line}>
        <ThemedText type="defaultSemiBold" themeColor="textSecondary" style={styles.fill}>
          {question}
        </ThemedText>
        <View style={styles.over}>
          {dated ? (
            <ThemedText type="small" themeColor="textSecondary">
              {over}
            </ThemedText>
          ) : null}
          <AppIcon name="chevronRight" size={16} color={theme.textSecondary} />
        </View>
      </View>
      <View style={styles.line}>
        <ThemedText type="subtitle" themeColor={answer.settled ? 'text' : 'textSecondary'} style={[styles.fill, styles.word]}>
          {word}
        </ThemedText>
        {under ? null : drawing}
      </View>
      <ThemedText themeColor="textSecondary">{answer.reason}</ThemedText>
      {under && drawing ? <View style={styles.under}>{drawing}</View> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  answer: { gap: Spacing.one, paddingVertical: Spacing.medium + Spacing.two },
  line: { flexDirection: 'row', alignItems: 'center', gap: Spacing.medium },
  over: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  fill: { flex: 1 },
  word: { fontSize: 28, lineHeight: 36 },
  under: { paddingTop: Spacing.two },
});
