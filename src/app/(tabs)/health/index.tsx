import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AnswerMark } from '@/components/answer-mark';
import { AppButton } from '@/components/app-button';
import { AppScreen } from '@/components/app-screen';
import { ErrorBanner } from '@/components/error-banner';
import { HealthAnswer } from '@/components/health-answer';
import { MonthView } from '@/components/month-view';
import { Surface } from '@/components/surface';
import { ThemedText } from '@/components/themed-text';
import { Tip } from '@/components/tip';
import { Horizon } from '@/constants/horizon';
import { Spacing } from '@/constants/theme';
import { useHealth } from '@/hooks/use-health';
import { usePullToRefresh } from '@/hooks/use-pull-to-refresh';
import { useEffectiveScheme, useTheme } from '@/hooks/use-theme';

/**
 * Health: how my heart is, my sleep, my fitness.
 *
 * Three answers in words, each with the figure it rests on, and at most one thing to try. That is
 * the whole screen: nothing on it has to be decoded, and what is behind an answer is a tap away.
 */
export default function HealthScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { access, connect, connecting, more, loading, error, dismissError, refresh, answers, drawn } = useHealth();
  const asleep = Horizon[useEffectiveScheme()].asleep[1];
  const { refreshControl } = usePullToRefresh(refresh);

  // No health store to answer from: the month still has its sky, and what was ticked in it.
  if (access === 'none') return <MonthView />;

  const nothing = answers !== null && [answers.heart, answers.sleep, answers.fitness].every(({ word }) => word === null);
  const rule = <View style={[styles.rule, { backgroundColor: theme.border }]} />;
  return (
    <AppScreen transparent refreshControl={access === 'open' ? refreshControl : undefined}>
      <ErrorBanner message={error} onDismiss={dismissError} />

      {access === 'ask' ? (
        <Surface padded contentStyle={styles.card}>
          <View style={styles.words}>
            <ThemedText type="heading">How are your heart, sleep and fitness?</ThemedText>
            <ThemedText themeColor="textSecondary">
              Qamar360 reads Apple Health on this iPhone and tells you in a few plain words. Nothing it reads is saved or
              uploaded.
            </ThemedText>
          </View>
          <AppButton onPress={() => void connect()} busy={connecting}>
            Connect Apple Health
          </AppButton>
        </Surface>
      ) : answers && nothing && !loading ? (
        // Never "you said no": a refusal and an empty record look the same from here.
        <Surface padded contentStyle={styles.words}>
          <ThemedText type="heading">Nothing to show yet</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Qamar360 sees what Apple Health holds and what you share from it. To change what it can see, open the Health
            app, tap your picture, then Apps.
          </ThemedText>
        </Surface>
      ) : answers ? (
        <View>
          <HealthAnswer question="Heart" over="Last 7 days" answer={answers.heart} mark={drawn && <AnswerMark drawn={drawn.heart} color={theme.accent} usual={answers.heart.usual} />} onPress={() => router.navigate('/health/heart')} />
          {rule}
          <HealthAnswer question="Sleep" over="Last 7 days" answer={answers.sleep} mark={drawn && <AnswerMark drawn={drawn.sleep} color={asleep} level={7} />} onPress={() => router.navigate('/health/sleep')} />
          {rule}
          <HealthAnswer question="Fitness" over="Last 4 weeks" answer={answers.fitness} mark={drawn && <AnswerMark {...drawn.trained} color={theme.accent} />} onPress={() => router.navigate('/health/fitness')} />
          {answers.tip ? (
            <View style={styles.tip}>
              <Tip>{answers.tip}</Tip>
            </View>
          ) : null}
          <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
            A guide for adults, not a medical check. If something feels wrong, see a doctor.
          </ThemedText>
        </View>
      ) : null}

      {more && access === 'open' ? (
        <Surface padded contentStyle={styles.card}>
          <View style={styles.words}>
            <ThemedText type="rowHeading">Share more for fuller answers</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Workouts, heart rate in sleep, breathing, Apple’s health alerts, and your age and sex, which some figures are read against.
            </ThemedText>
          </View>
          <AppButton onPress={() => void connect()} busy={connecting}>
            Choose what to share
          </AppButton>
        </Surface>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  rule: { height: StyleSheet.hairlineWidth },
  tip: { marginTop: Spacing.two },
  note: { marginTop: Spacing.three },
  card: { gap: Spacing.three },
  words: { gap: Spacing.one },
});
