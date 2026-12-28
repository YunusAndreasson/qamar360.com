import {
  BlurMask, Circle, drawAsImage, Group, LinearGradient, loadData, Path, RadialGradient, Rect, Skia,
  SweepGradient, vec, type SkImage,
} from '@shopify/react-native-skia';
import { Directory, File } from 'expo-file-system';
import { widgetsDirectory } from 'expo-widgets';

import { MoonSurface, NEAR_SIDE } from '@/components/moon-body';
import { Colors } from '@/constants/theme';
import { mixHex } from '@/lib/color';

import { skies, skyStars, type Sky } from './sky';

import type { Reading } from './model';

const SIZE = 320;
const C = SIZE / 2;
const ring = 'M 160 12 A 148 148 0 1 1 160 308 A 148 148 0 1 1 160 12';
let texture: Promise<SkImage | null> | undefined;

// A filename describes the drawing, never the account. A fresh URI also defeats launcher image caches.
export async function artwork({ card, phase, fraction }: Reading): Promise<string | undefined> {
  if (!widgetsDirectory || (!phase && fraction === undefined)) return;
  const light = phase ? Math.round(phase.illumination * 10000) : 0;
  const arc = fraction === undefined ? -1 : Math.round(fraction * 10000);
  // Reuse Orbit's artwork and its account-change cleanup for personal Moon rings.
  const kind = card.kind === 'moon' && fraction !== undefined ? 'orbit' : card.kind;
  const name = `qamar-5-${kind}-${light}-${phase?.waxing ? 'w' : 'e'}-${arc}.png`;
  const file = new File(widgetsDirectory, name);
  if (file.exists && file.size) return file.uri;
  const colors = Colors.dark;
  const surface = phase
    ? await (texture ??= loadData(NEAR_SIDE, data => Skia.Image.MakeImageFromEncoded(data)).catch(() => null))
    : null;
  if (phase && !surface) {
    texture = undefined;
    return;
  }
  const done = fraction === 1;
  const accent = done ? colors.complete : colors.accent;
  const tail = done ? accent : mixHex(colors.orbitTrack, accent, 0.62);
  const angle = (fraction ?? 0) * Math.PI * 2;
  const x = C + 148 * Math.sin(angle);
  const y = C - 148 * Math.cos(angle);
  const center = vec(C, C);
  const image = await drawAsImage(
    <Group>
      {fraction !== undefined ? (
        <Group>
          <Path path={ring} style="stroke" strokeWidth={18} color={colors.orbitTrack} />
          {fraction > 0 ? (
            <Group>
              {/* A round stroke would sample the bright end of the gradient just before 12 o'clock. */}
              <Circle cx={C} cy={C - 148} r={9} color={tail} />
              <Path path={ring} style="stroke" strokeWidth={18} color={accent} end={fraction}>
                {!done ? (
                  <SweepGradient c={center} origin={center} transform={[{ rotate: -Math.PI / 2 }]}
                    colors={[tail, accent]} end={360 * fraction} />
                ) : null}
              </Path>
              {!done ? (
                <Circle cx={x} cy={y} r={9} color={accent}>
                  <BlurMask blur={8} style="outer" />
                </Circle>
              ) : null}
              <Circle cx={x} cy={y} r={9} color={accent} />
            </Group>
          ) : null}
        </Group>
      ) : null}
      {phase ? (
        <MoonSurface surface={surface} cx={C} cy={C} size={fraction === undefined ? 284 : 252}
          illumination={phase.illumination} waxing={phase.waxing} brightness={1}
          light={colors.moonlight} night={colors.moonNight} aura />
      ) : done ? (
        <Path path="M 99 161 L 142 204 L 222 117" style="stroke" strokeWidth={17}
          strokeCap="round" strokeJoin="round" color={accent} />
      ) : <Circle cx={C} cy={C} r={13} color={accent} />}
      {/* Fade the unringed moon's halo from the lunar limb to the image edge. */}
      {phase && fraction === undefined ? (
        <Rect x={0} y={0} width={SIZE} height={SIZE} blendMode="dstIn">
          <RadialGradient c={center} r={C} colors={['#FFFFFFFF', '#FFFFFF00']} positions={[142 / C, 1]} />
        </Rect>
      ) : null}
    </Group>,
    { width: SIZE, height: SIZE },
  );
  if (!image) return;
  try {
    await file.write(image.encodeToBytes());
    return file.uri;
  } finally {
    image.dispose();
  }
}

export function pruneArtwork(clearPersonal = false) {
  if (!widgetsDirectory) return;
  for (const file of new Directory(widgetsDirectory).list()) {
    if (!(file instanceof File) || !file.name.startsWith('qamar-')) continue;
    const personal = !file.name.includes('-moon-');
    // Keep files referenced by the full seven-day timeline, plus a reload grace period.
    const age = Date.now() - (file.lastModified ?? Date.now());
    if ((personal && clearPersonal) || age > (personal ? 2 : 10) * 86400000) file.delete();
  }
}

// These fourteen small backgrounds contain no user data. Keep them separate from
// qamar-* so account changes and progress cleanup never invalidate a timeline.
async function drawSky(sky: Sky, wide: boolean) {
  if (!widgetsDirectory) return;
  const width = wide ? 640 : 320;
  const file = new File(widgetsDirectory, `sky-${wide ? 1 : 2}-${sky}-${width}.png`);
  if (file.exists && file.size) return file.uri;
  const image = await drawAsImage(
    <Group>
      <Rect x={0} y={0} width={width} height={SIZE}>
        <LinearGradient start={vec(0, 0)} end={vec(0, SIZE)} colors={skies[sky].colors} />
      </Rect>
      {skyStars(sky, wide).map(({ x, y, r, opacity }) => (
        <Circle key={x} cx={x} cy={y} r={r} opacity={opacity} color="#E4F2FC" />
      ))}
    </Group>,
    { width, height: SIZE },
  );
  if (!image) return;
  try {
    await file.write(image.encodeToBytes());
    return file.uri;
  } finally {
    image.dispose();
  }
}

const pending = new Map<Sky, Promise<{ compact?: string; wide?: string }>>();
export function skyArtwork(sky: Sky) {
  const drawing = pending.get(sky);
  if (drawing) return drawing;
  const result = Promise.all([drawSky(sky, false), drawSky(sky, true)])
    .then(([compact, wide]) => ({ compact, wide }))
    .finally(() => pending.delete(sky));
  pending.set(sky, result);
  return result;
}
