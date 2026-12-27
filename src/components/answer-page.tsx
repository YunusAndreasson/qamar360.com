import { StyleSheet, View } from 'react-native';

import { AppScreen } from '@/components/app-screen';
import { DisclosureRow } from '@/components/disclosure-row';
import { HealthRow } from '@/components/health-row';
import { SeparatedRows } from '@/components/separated-rows';
import { Surface } from '@/components/surface';
import { ThemedText } from '@/components/themed-text';
import { Tip } from '@/components/tip';
import { Spacing } from '@/constants/theme';
import type { Answer, Group, Measure } from '@/lib/health-verdict';

import type { ReactNode } from 'react';

/**
 * What is behind one of the three answers: the word again, the days it rests on with their figure over
 * them, and the two or three figures that say most beside it. The rest is there for whoever asks, and
 * folded for everyone else.
 */
export function AnswerPage({
  answer,
  graph,
  link,
  about,
  more,
  extra = [],
  rule,
}: {
  answer: Answer;
  /** The days it rests on, under what is said of them all. */
  graph?: ((title: ReactNode) => ReactNode) | null;
  /** A way on from here. */
  link?: ReactNode;
  /** What the other measurements are about: "heart". */
  about: string;
  /** A graph of its own over them. */
  more?: { title: string; graph: ReactNode } | null;
  /** Groups the answer knows nothing of. */
  extra?: readonly Group[];
  /** How the answer is worked out, a paragraph each. */
  rule: readonly string[];
}) {
  const figures = answer.basis.filter(({ said }) => !said);
  const groups = [...answer.also, ...extra];
  // The figure and what it is held against stand over the graph, and aren't said twice.
  const lead = answer.figure && graph && !answer.alert ? undefined : answer.reason;
  const title = (
    <View accessible style={styles.lead}>
      <ThemedText type="subtitle" themeColor={answer.settled ? 'text' : 'textSecondary'}>
        {answer.word ?? 'No readings yet'}
      </ThemedText>
      {lead ? <ThemedText themeColor="textSecondary">{lead}</ThemedText> : null}
    </View>
  );
  return (
    <AppScreen transparent contentStyle={styles.content}>
      {graph ? graph(title) : title}
      {figures.length || link ? (
        <Surface>
          <SeparatedRows trailing={link}>{figures.map(row)}</SeparatedRows>
        </Surface>
      ) : null}
      {answer.tip ? <Tip>{answer.tip}</Tip> : null}
      <View>
        {groups.length || more ? (
          <DisclosureRow label={`Other ${about} measurements`} expandHint="Shows what else was measured" collapseHint="Hides it">
            <View style={styles.more}>
              {more ? (
                <View style={styles.year}>
                  <ThemedText type="defaultSemiBold" accessibilityRole="header">
                    {more.title}
                  </ThemedText>
                  {more.graph}
                </View>
              ) : null}
              {groups.map(({ title, measures }) => (
                <View key={title}>
                  <ThemedText type="defaultSemiBold" accessibilityRole="header">
                    {title}
                  </ThemedText>
                  <View style={styles.rows}>
                    <SeparatedRows inset>{measures.map(row)}</SeparatedRows>
                  </View>
                </View>
              ))}
            </View>
          </DisclosureRow>
        ) : null}
        <DisclosureRow label="How this is worked out" expandHint="Shows the rule" collapseHint="Hides it">
          <View style={styles.rule}>
            {rule.map((paragraph) => (
              <ThemedText key={paragraph} type="small" themeColor="textSecondary">
                {paragraph}
              </ThemedText>
            ))}
          </View>
        </DisclosureRow>
      </View>
    </AppScreen>
  );
}

const row = ({ label, value, unit, spoken, beside }: Measure) => (
  <HealthRow key={label} label={label} sublabel={beside} value={value} unit={unit} spoken={spoken} />
);

const styles = StyleSheet.create({
  content: { gap: Spacing.four },
  lead: { gap: Spacing.half },
  more: { gap: Spacing.four, paddingTop: Spacing.two, paddingBottom: Spacing.four },
  year: { gap: Spacing.medium },
  // On the page itself and not in a card: a row's own padding would set it in from its heading.
  rows: { marginHorizontal: -Spacing.three },
  rule: { gap: Spacing.two, paddingBottom: Spacing.two },
});
