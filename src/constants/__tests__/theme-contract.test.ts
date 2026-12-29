/**
 * The colour contract — what the palette PROMISES, enforced.
 *
 * The semantic roles in theme.ts alias onto generated Radix-style scales (palette.ts).
 * Radix's scale guarantees are informal ("step 11/12 hold Lc 60/90 on step 2"); this suite makes
 * the ones this app relies on formal, against the roles components actually consume. Thresholds
 * are tight round numbers the current palette clears — when retuning curves in
 * scripts/gen-palette.mjs, a failure here means a real legibility regression, not test noise.
 */

import { describe, expect, it } from '@jest/globals';
import Color from 'colorjs.io';

import { palette } from '@/constants/palette';
import { Colors, ContrastColors, type ThemeColor } from '@/constants/theme';
import { srgbTwin } from '@/lib/wide-color';

import appJson from '../../../app.json';

import type { ExpoConfig } from 'expo/config';

type Scheme = 'light' | 'dark';
const SCHEMES: Scheme[] = ['light', 'dark'];
const SCALES = ['night', 'steel', 'moon', 'ember'] as const;

/** APCA lightness contrast, polarity-insensitive. Argument order: (background, text). */
function apca(bg: string, text: string): number {
  return Math.abs(Color.contrast(new Color(bg), new Color(text), 'APCA'));
}

function wcag(a: string, b: string): number {
  return Color.contrast(new Color(a), new Color(b), 'WCAG21');
}

/** Assert APCA Lc of every (background, text) role pair clears `min` in both schemes. */
function expectApca(pairs: [bg: ThemeColor, text: ThemeColor][], min: number) {
  for (const scheme of SCHEMES) {
    for (const [bg, text] of pairs) {
      expect(apca(Colors[scheme][bg], Colors[scheme][text])).toBeGreaterThanOrEqual(min);
    }
  }
}

/** Assert WCAG 2.1 ratio of every role pair clears `min` in both schemes. */
function expectWcag(pairs: [a: ThemeColor, b: ThemeColor][], min: number) {
  for (const scheme of SCHEMES) {
    for (const [a, b] of pairs) {
      expect(wcag(Colors[scheme][a], Colors[scheme][b])).toBeGreaterThanOrEqual(min);
    }
  }
}

describe('APCA text contracts (Radix step-11/12 semantics)', () => {
  it('primary text holds Lc 90 on every reading surface', () => {
    expectApca(
      [
        ['background', 'text'],
        ['backgroundElement', 'text'],
        ['backgroundSelected', 'text'],
      ],
      90,
    );
  });

  it('primary text holds Lc 80 on the elevated overlay panel', () => {
    expectApca([['backgroundElevated', 'text']], 80);
  });

  it('secondary text holds Lc 60 on page and card (the Radix step-11 promise)', () => {
    expectApca(
      [
        ['background', 'textSecondary'],
        ['backgroundElement', 'textSecondary'],
      ],
      60,
    );
  });

  it('text on the accent solid holds Lc 65', () => {
    expectApca([['accent', 'accentText']], 65);
  });

  it('disabled text stays above the legibility floor (Lc 15 — deliberate, WCAG-exempt)', () => {
    expectApca([['backgroundElement', 'textDisabled']], 15);
  });
});

describe('WCAG 2.1 contracts (non-text UI and coloured text)', () => {
  it('completed labels and secondary readings remain readable on resting and pressed rows', () => {
    for (const role of ['textCompleted', 'textSecondary'] as const) {
      expectWcag([[role, 'backgroundElement'], [role, 'backgroundSelected'], [role, 'background']], 4.5);
    }
    expectWcag([['complete', 'backgroundSelected']], 3);
  });

  it('interactive control outlines clear 3:1 on cards and recessed controls', () => {
    expectWcag([['controlTrack', 'backgroundElement'], ['controlTrack', 'backgroundSelected']], 3);
  });

  it('the empty orbit stays visible and both progress strokes separate from its groove', () => {
    expectWcag([['orbitTrack', 'backgroundElement']], 1.5);
    expectWcag([['accent', 'orbitTrack'], ['complete', 'orbitTrack']], 3);
  });

  it('accent clears 4.5:1 on interactive surfaces', () => {
    expectWcag([['accent', 'backgroundElement']], 4.5);
    expectWcag([['accent', 'background'], ['accent', 'accentSubtle'], ['accent', 'backgroundSelected']], 4.5);
  });

  it('danger clears 4.5:1 as a destructive text label', () => {
    expectWcag([['danger', 'backgroundElement'], ['danger', 'background'], ['danger', 'dangerSubtle']], 4.5);
  });

  it('completion light clears 3:1 everywhere it shines (page, card, celebration panel)', () => {
    expectWcag(
      [
        ['complete', 'background'],
        ['complete', 'backgroundElement'],
        ['complete', 'backgroundElevated'],
      ],
      3,
    );
  });

  it('text on solids also clears 4.5:1', () => {
    expectWcag([['accentText', 'accent']], 4.5);
  });
});

describe('Display P3 (what iOS draws, plugins/with-display-p3.js)', () => {
  // The same numbers read in the wider space: every promise above has to survive it.
  const p3 = (hex: string) => {
    const [r, g, b] = new Color(hex).srgb;
    return new Color('p3', [r ?? 0, g ?? 0, b ?? 0]);
  };

  it('text contrast holds within a hair of sRGB', () => {
    for (const scheme of SCHEMES) {
      const colors = Colors[scheme];
      for (const [bg, text, min] of [
        ['backgroundElement', 'accent', 4.5],
        ['backgroundElement', 'danger', 4.5],
        ['accent', 'accentText', 4.5],
        ['backgroundElement', 'textSecondary', 4.5],
        ['background', 'complete', 3],
      ] as const) {
        expect(Color.contrast(p3(colors[bg]), p3(colors[text]), 'WCAG21')).toBeGreaterThanOrEqual(min);
      }
    }
  });

  it('what Skia and SwiftUI are given looks like what React Native draws', () => {
    for (const scheme of SCHEMES) {
      for (const role of ['accent', 'complete', 'glow', 'moonlight', 'moonNight', 'orbitTrack'] as const) {
        const hex = Colors[scheme][role];
        expect(p3(hex).deltaE(new Color(srgbTwin(hex)), 'OK')).toBeLessThan(0.005);
      }
    }
  });
});

describe('more contrast (Increase Contrast, High contrast text)', () => {
  const at = (scheme: Scheme, bg: ThemeColor, text: ThemeColor) =>
    wcag(ContrastColors[scheme][bg], ContrastColors[scheme][text]);

  it('every reading ink clears AAA (7:1) on page, card and pressed row', () => {
    for (const scheme of SCHEMES) {
      for (const bg of ['background', 'backgroundElement', 'backgroundSelected'] as const) {
        for (const ink of ['text', 'textSecondary', 'textCompleted'] as const) {
          expect(at(scheme, bg, ink)).toBeGreaterThanOrEqual(7);
        }
      }
    }
  });

  it('accent and danger clear AAA on a card, and text on the accent holds', () => {
    for (const scheme of SCHEMES) {
      expect(at(scheme, 'backgroundElement', 'accent')).toBeGreaterThanOrEqual(7);
      expect(at(scheme, 'backgroundElement', 'danger')).toBeGreaterThanOrEqual(7);
      expect(at(scheme, 'accent', 'accentText')).toBeGreaterThanOrEqual(7);
    }
  });

  it('nothing gets quieter than the everyday palette', () => {
    for (const scheme of SCHEMES) {
      const page = Colors[scheme].backgroundElement;
      for (const role of Object.keys(Colors.light) as ThemeColor[]) {
        if (ContrastColors[scheme][role] === Colors[scheme][role]) continue;
        expect(wcag(ContrastColors[scheme][role], page)).toBeGreaterThan(wcag(Colors[scheme][role], page));
      }
    }
  });
});

describe('scale structure', () => {
  it('every ladder is strictly monotone in luminance (light descends, dark ascends)', () => {
    for (const scheme of SCHEMES) {
      for (const scale of SCALES) {
        const luminances = Object.entries(palette[scheme][scale])
          .filter(([key]) => key !== 'contrast')
          .sort(([a], [b]) => Number(a) - Number(b))
          .map(([, hex]) => new Color(hex).luminance);
        expect(luminances).toHaveLength(12);
        luminances.forEach((current, i) => {
          if (i === 0) return;
          const previous = luminances[i - 1] ?? Number.NaN;
          const step = scheme === 'light' ? previous - current : current - previous;
          expect(step).toBeGreaterThan(0);
        });
      }
    }
  });
});

describe('native launch sync', () => {
  it('app.json splash matches each appearance, and the adaptive icon the dark background (seamless launch seam)', () => {
    const dark = Colors.dark.background.toUpperCase();
    expect(appJson.expo.android.adaptiveIcon.backgroundColor.toUpperCase()).toBe(dark);
    // A flat background is the colour above, never an image that silently overrides it (an image
    // wins over `backgroundColor`, which is how a stale #10131B tile outlived a retune).
    expect('backgroundImage' in appJson.expo.android.adaptiveIcon).toBe(false);
    const plugins = appJson.expo.plugins as NonNullable<ExpoConfig['plugins']>;
    const splash = plugins.find(
      (p): p is [string, { backgroundColor: string; dark: { backgroundColor: string }; android: { image: string; dark: { image: string } } }] =>
        Array.isArray(p) && p[0] === 'expo-splash-screen',
    );
    // Light by default and dark under `dark`, each the app's own page: launching never flashes
    // the other appearance's background before the first frame.
    expect(splash?.[1].backgroundColor.toUpperCase()).toBe(Colors.light.background.toUpperCase());
    expect(splash?.[1].dark.backgroundColor.toUpperCase()).toBe(dark);
    expect(splash?.[1]).not.toHaveProperty('image');
    expect(splash?.[1].dark).not.toHaveProperty('image');
    // Android always shows a splash, with the app's mark in it: dark ink by day, white by night.
    expect(splash?.[1].android.image).toBe('./assets/images/splash-icon-light.png');
    expect(splash?.[1].android.dark.image).toBe(appJson.expo.android.adaptiveIcon.foregroundImage);
    expect(appJson.expo.updates.fallbackToCacheTimeout).toBe(0);
  });

  it('app.json notification tint matches the dark accent (a palette retune must not strand it)', () => {
    const plugins = appJson.expo.plugins as NonNullable<ExpoConfig['plugins']>;
    const notifications = plugins.find(
      (p): p is [string, { color: string; icon: string }] => Array.isArray(p) && p[0] === 'expo-notifications',
    );
    expect(notifications?.[1].color.toUpperCase()).toBe(Colors.dark.accent.toUpperCase());
    expect(notifications?.[1].icon).toBe('./assets/images/notification-icon.png');
  });

  it('the pre-rendered notification moons are painted in the dark theme’s own two colours', () => {
    // scripts/gen-moons.mjs is plain Node and cannot import the palette, so it hardcodes these.
    // A retune that moves either one has to re-run `npm run gen:moons`, or the moon on the lock
    // screen stops matching the moon on the Progress hero.
    const LIT = '#F4EACB';
    const SHADOW = '#12161D';
    expect(LIT.toUpperCase()).toBe(Colors.dark.complete.toUpperCase());
    expect(SHADOW.toUpperCase()).toBe(Colors.dark.backgroundElement.toUpperCase());
  });
});
