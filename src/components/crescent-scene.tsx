import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, RadialGradient, Rect, Stop, Text } from 'react-native-svg';

import { palette } from '@/constants/palette';
import { Colors, Radius } from '@/constants/theme';
import { brightPlanets, type CrescentSighting } from '@/lib/crescent';
import { azFrom, fitScene, moonTrack } from '@/lib/crescent-scene';
import { compassPoint, litEdge } from '@/lib/crescent-watch';
import { moonPhasePath } from '@/lib/moon';
import { SUN_WARM } from '@/lib/sun';

const HEIGHT = 288;
/** Where the horizon runs, leaving ground for the compass below it. */
const HORIZON = 236;
const MOON_R = 15;
/** The thinnest the lit edge is drawn. The real one, a hundredth of the disc, would be a hair. */
const MIN_LIT = 0.075;
/** Compass points nearer the edge than this lose letters. */
const LABEL_ROOM = 22;
/** Half the width of the word under the sun's mark, and some air. */
const SUNSET_ROOM = 30;

/** Dusk is dusk whatever the app's theme: this is a window, like the disc of night the large moons
 *  sit in on a light page ({@link Colors}.light.moonNight). */
const SKY = {
  // Evening blue, a shade fuller than the app's own steel: beside the dusk that reads as grey.
  zenith: '#0D1830',
  high: '#1D3354',
  low: '#4A6484',
  dusk: SUN_WARM,
  sun: '#FFD9B0',
  ground: palette.dark.night[3],
  ink: Colors.dark.text,
  quiet: Colors.dark.textSecondary,
  moon: Colors.dark.moonlight,
} as const;

/**
 * The western sky of one evening, at the best moment to look: the moon where it will stand, its lit
 * edge turned as it will be turned, over the spot where the sun went down.
 *
 * Still, on purpose. The one thing it has to teach is a place, and the way there is in the drawing:
 * the sun's mark on the horizon, the height above it, and the way the moon goes down.
 */
export function CrescentScene({ sighting, lat, lon }: { sighting: CrescentSighting; lat: number; lon: number }) {
  const [width, setWidth] = useState(0);
  const { best, moonAlt, moonAz, sunsetAz, litAngle, illumination, verdict, moonset } = sighting;
  const track = useMemo(() => moonTrack(sighting, lat, lon), [sighting, lat, lon]);
  const planets = useMemo(() => brightPlanets(best, lat, lon), [best, lat, lon]);

  const summary = moonset
    ? `Drawing of the sky in the ${compassPoint(moonAz)}. The moon stands ${Math.max(1, Math.round(moonAlt))} degrees above the horizon, its lit edge facing ${litEdge(litAngle)}.`
    : 'Drawing of the evening sky. The moon is below the horizon.';

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={summary}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={styles.frame}>
      {width > 0 ? (
        <Drawing
          {...{ width, track, planets, sighting }}
          key={`${sunsetAz}`}
          moon={{ illumination: Math.max(MIN_LIT, illumination), litAngle, found: verdict !== 'none' }}
        />
      ) : null}
    </View>
  );
}

function Drawing({
  width,
  sighting,
  track,
  planets,
  moon,
}: {
  width: number;
  sighting: CrescentSighting;
  track: ReturnType<typeof moonTrack>;
  planets: ReturnType<typeof brightPlanets>;
  moon: { illumination: number; litAngle: number; found: boolean };
}) {
  const { moonAlt, moonAz, sunsetAz, moonset } = sighting;
  const { x, y, scale, middle, halfWidth } = fitScene(sighting, track, width, HORIZON);
  const sunX = x(sunsetAz);
  const mx = x(moonAz);
  const my = y(moonAlt);
  // Every point of eight that fits; the sixteen only when the view is too narrow to hold two of those.
  const step = halfWidth > 40 ? 45 : 22.5;
  const points = Array.from({ length: 360 / step }, (_, i) => i * step)
    .map((az) => ({ az, at: x(az), off: Math.abs(azFrom(middle, az)) }))
    .filter(({ at, off }) => off < 90 && at > LABEL_ROOM && at < width - LABEL_ROOM);
  const path = track.map(({ alt, az }, i) => `${i ? 'L' : 'M'} ${x(az).toFixed(1)} ${y(Math.max(0, alt)).toFixed(1)}`).join(' ');
  const inView = planets.filter(({ alt, az }) => {
    const px = x(az);
    const py = y(alt);
    return px > 12 && px < width - 60 && py > 14 && Math.abs(azFrom(middle, az)) < 90 && Math.hypot(px - mx, py - my) > 2 * MOON_R;
  });
  // The height is written on the side away from the sun's mark, where nothing else stands.
  const heightLeft = mx < sunX || mx > width - 70;

  return (
    <Svg width={width} height={HEIGHT}>
      <Defs>
        <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={SKY.zenith} />
          <Stop offset="0.55" stopColor={SKY.high} />
          <Stop offset="1" stopColor={SKY.low} />
        </LinearGradient>
        {/* Sized by the ellipse it fills: react-native-svg misplaces a user-space gradient with two radii. */}
        <RadialGradient id="dusk" cx="50%" cy="50%" rx="50%" ry="50%">
          <Stop offset="0" stopColor={SKY.dusk} stopOpacity={0.95} />
          <Stop offset="0.3" stopColor={SKY.dusk} stopOpacity={0.5} />
          <Stop offset="0.65" stopColor={SKY.dusk} stopOpacity={0.14} />
          <Stop offset="1" stopColor={SKY.dusk} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="halo" gradientUnits="userSpaceOnUse" cx={mx} cy={my} r={MOON_R * 2.6}>
          <Stop offset="0" stopColor={SKY.moon} stopOpacity={0.16} />
          <Stop offset="0.5" stopColor={SKY.moon} stopOpacity={0.06} />
          <Stop offset="1" stopColor={SKY.moon} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width={width} height={HORIZON} fill="url(#sky)" />
      <Ellipse cx={sunX} cy={HORIZON} rx={width * 0.8} ry={HORIZON * 0.6} fill="url(#dusk)" />

      {inView.map(({ name, alt, az }) => (
        <G key={name}>
          <Circle cx={x(az)} cy={y(alt)} r={2.2} fill={SKY.ink} />
          <Text x={x(az) + 8} y={y(alt) + 4} fontSize={12} fill={SKY.quiet}>
            {name}
          </Text>
        </G>
      ))}

      {moonset ? (
        <>
          {/* Its way down, so someone who is late knows which way to look. */}
          <Path d={path} stroke={SKY.moon} strokeOpacity={0.45} strokeWidth={1.5} strokeDasharray="1 6" strokeLinecap="round" fill="none" />
          {moonAlt * scale > MOON_R * 2 ? (
            <>
              <Line x1={mx} x2={mx} y1={my + MOON_R + 6} y2={HORIZON} stroke={SKY.ink} strokeOpacity={0.55} strokeWidth={1} />
              <Text
                x={mx + (heightLeft ? -8 : 8)}
                y={(my + MOON_R + 6 + HORIZON) / 2 + 5}
                textAnchor={heightLeft ? 'end' : 'start'}
                fontSize={14}
                fontWeight="600"
                fill={SKY.ink}>
                {`${Math.round(moonAlt)}°`}
              </Text>
            </>
          ) : null}
          {moon.found ? <Circle cx={mx} cy={my} r={MOON_R * 2.6} fill="url(#halo)" /> : null}
          {moon.found ? (
            <Path
              d={moonPhasePath(mx, my, MOON_R, moon.illumination, true)}
              // The path is lit from the right, 90° clockwise from up.
              transform={`rotate(${moon.litAngle - 90} ${mx} ${my})`}
              fill={SKY.moon}
            />
          ) : (
            // A moon nobody can see: where it is, and that it isn't there to be found.
            <Circle cx={mx} cy={my} r={MOON_R} stroke={SKY.ink} strokeOpacity={0.6} strokeWidth={1} strokeDasharray="2 4" fill="none" />
          )}
        </>
      ) : null}

      <Rect y={HORIZON} width={width} height={HEIGHT - HORIZON} fill={SKY.ground} />
      {/* Where the sun went down: the mark the directions are given from. */}
      <Path d={`M ${sunX - 10} ${HORIZON} A 10 10 0 0 1 ${sunX + 10} ${HORIZON} Z`} fill={SKY.sun} />
      <Text x={Math.min(width - SUNSET_ROOM, Math.max(SUNSET_ROOM, sunX))} y={HORIZON + 41} textAnchor="middle" fontSize={12} fill={SKY.sun}>
        Sunset
      </Text>
      {points.map(({ az, at }) => (
        <G key={az}>
          <Line x1={at} x2={at} y1={HORIZON} y2={HORIZON + 6} stroke={SKY.quiet} strokeWidth={1} />
          <Text x={at} y={HORIZON + 21} textAnchor="middle" fontSize={13} fontWeight="600" fill={SKY.quiet}>
            {initials(az)}
          </Text>
        </G>
      ))}
    </Svg>
  );
}

/** "west-southwest" → "WSW". */
function initials(az: number): string {
  return compassPoint(az)
    .replace(/north|south|east|west/g, (word) => word.charAt(0).toUpperCase())
    .replace('-', '');
}

const styles = StyleSheet.create({
  frame: { height: HEIGHT, borderRadius: Radius.card, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: SKY.ground },
});
