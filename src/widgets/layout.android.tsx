import { Column, Image, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, fillMaxSize, height, openURL, paddingAll, size, width } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import { samples, type Card } from './card';

const layout = (p: Card, env: WidgetEnvironment) => {
  'widget';
  const ink = p.colors?.[env.colorScheme ?? 'dark'] ?? {
    background: '#060910', text: '#F5F6F8', secondary: '#B1BBC9', accent: '#89C2E3',
  };
  const root = [fillMaxSize(), cornerRadius(24), background(ink.background), paddingAll(8), openURL(p.url)];
  const side = p.wide ? 92 : 56;
  const art = p.image ? (
    <Image source={{ uri: p.image }} contentDescription={null} modifiers={[size(side, side)]} />
  ) : null;
  const title = (
    <Text maxLines={1} color={ink.secondary} style={{ fontSize: p.wide ? 14 : 12 }}>{p.title}</Text>
  );
  const value = (
    <Text maxLines={p.kind === 'moon' ? 2 : 1} color={ink.text}
      style={{ fontSize: p.kind === 'moon' ? (p.wide ? 21 : 15) : (p.wide ? 30 : 20), fontWeight: 'bold', textAlign: p.wide ? 'start' : 'center' }}>
      {p.value}
    </Text>
  );
  const stamp = <Text maxLines={1} color={ink.secondary} style={{ fontSize: 12 }}>{p.date}</Text>;
  if (p.wide) {
    return (
      <Row modifiers={root} verticalAlignment="center" horizontalArrangement="center">
        {art}
        {art ? <Spacer modifiers={[width(16)]} /> : null}
        <Column horizontalAlignment="start">
          {title}
          {value}
          {p.detail ? <Text color={ink.accent} maxLines={2} style={{ fontSize: 13 }}>{p.detail}</Text> : null}
          {p.date ? stamp : null}
        </Column>
      </Row>
    );
  }
  return (
    <Column modifiers={root} horizontalAlignment="center" verticalArrangement="center">
      {art}
      {art ? <Spacer modifiers={[height(3)]} /> : null}
      {value}
      {p.date ? stamp : title}
    </Column>
  );
};

const moon = createWidget('QamarMoon', layout, samples.moon);
const today = createWidget('QamarToday', layout, samples.today);
const orbit = createWidget('QamarOrbit', layout, samples.orbit);
const moonWide = createWidget('QamarMoonWide', layout, { ...samples.moon, wide: true });
const todayWide = createWidget('QamarTodayWide', layout, { ...samples.today, wide: true });
const orbitWide = createWidget('QamarOrbitWide', layout, { ...samples.orbit, wide: true });

export function publish(entries: { date: Date; props: Card }[]) {
  const props = entries[0]!.props;
  ({ moon, today, orbit })[props.kind].updateSnapshot(props);
  ({ moon: moonWide, today: todayWide, orbit: orbitWide })[props.kind].updateSnapshot({ ...props, wide: true });
}
