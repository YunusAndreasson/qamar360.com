import { HStack, Image, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  accessibilityHidden, accessibilityLabel, aspectRatio, containerBackground, font, foregroundStyle, frame, lineLimit, minimumScaleFactor,
  monospacedDigit, padding, resizable, widgetAccentedRenderingMode, widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import { samples, type Card } from './card';

const layout = (p: Card, env: WidgetEnvironment) => {
  'widget';
  const family = env.widgetFamily;
  const wide = family === 'systemMedium';
  const circle = family === 'accessoryCircular';
  const lock = family === 'accessoryRectangular';
  const ink = p.colors?.dark ?? {
    background: '#060910', text: '#ECEEF2', secondary: '#AEB3BD', accent: '#89C2E3',
  };
  const full = !env.widgetRenderingMode || env.widgetRenderingMode === 'fullColor';
  const sky = full ? (wide ? p.sky?.wide : p.sky?.compact) : undefined;
  const root = [containerBackground(full ? p.sky?.background ?? ink.background : ink.background, 'widget'), widgetURL(p.url)];
  const fit = [lineLimit(1), minimumScaleFactor(0.65)];
  if (family === 'accessoryInline') return <Text modifiers={root}>{p.value}</Text>;
  const solo = family === 'systemSmall' && p.kind === 'moon' && !!p.image;
  const side = circle ? 50 : lock ? 38 : wide ? 108 : 78;
  const art = p.image ? (
    <Image uiImage={p.image} modifiers={[
      resizable(), widgetAccentedRenderingMode('accentedDesaturated'),
      ...(solo ? [aspectRatio({ ratio: 1, contentMode: 'fit' }), padding({ all: 16 })] : [frame({ width: side, height: side })]),
      accessibilityLabel(p.title + ', ' + p.value),
    ]} />
  ) : (
    <Image systemName={p.kind === 'moon' ? 'moon.stars.fill' : 'circle.dashed'} size={side * 0.7} />
  );
  if (circle) return <VStack modifiers={root}>{art}</VStack>;
  if (lock) {
    return (
      <HStack spacing={7} modifiers={root}>
        {art}
        <VStack alignment="leading" spacing={1}>
          <Text modifiers={[font({ textStyle: 'caption' }), ...fit]}>{p.title}</Text>
          <Text modifiers={[font({ textStyle: 'headline' }), ...fit]}>{p.value}</Text>
        </VStack>
      </HStack>
    );
  }
  const title = p.kind === 'moon' ? null : (
    <Text modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(ink.secondary), ...fit]}>{p.title}</Text>
  );
  const value = (
    <Text modifiers={[
      font({ size: p.kind === 'moon' ? (wide ? 25 : 18) : (wide ? 36 : 24), weight: 'semibold', design: 'rounded' }),
      monospacedDigit(), foregroundStyle(ink.text), ...fit,
    ]}>{p.value}</Text>
  );
  return (
    <ZStack modifiers={root}>
      {sky ? <Image uiImage={sky} modifiers={[resizable(), accessibilityHidden(true)]} /> : null}
      {solo ? art : wide ? (
        <HStack spacing={18} modifiers={[padding({ all: 16 })]}>
          {art}
          <VStack alignment="leading" spacing={5}>
            {title}
            {value}
            {p.detail ? <Text modifiers={[font({ textStyle: 'footnote' }), foregroundStyle(ink.accent), lineLimit(2)]}>{p.detail}</Text> : null}
          </VStack>
        </HStack>
      ) : (
        <VStack spacing={4} modifiers={[padding({ horizontal: 12 })]}>
          {art}
          {value}
          {title}
        </VStack>
      )}
    </ZStack>
  );
};

const moon = createWidget('QamarMoon', layout, samples.moon);
const today = createWidget('QamarToday', layout, samples.today);
const orbit = createWidget('QamarOrbit', layout, samples.orbit);

export function publish(entries: { date: Date; props: Card }[]) {
  ({ moon, today, orbit })[entries[0]!.props.kind].updateTimeline(entries);
}
