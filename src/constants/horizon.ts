import type { SkyPaint } from '@/lib/health-month';

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as readonly [number, number, number];

/**
 * The colours of the Health tab's month, which is a picture of the sky before it is a chart.
 *
 * Not theme roles: they belong to one drawing, and they are chosen against each other. `asleep` is
 * a pair, the bar's colour below Fajr and above sunrise, because one tone can't clear both a lapis
 * night and a white morning. Measured on their own grounds: asleep on night 8.0:1 dark and 7.1:1
 * light, the up line 3.7:1 and 4.6:1.
 */
export const Horizon = {
  dark: {
    asleep: ['#97A5B8', '#97A5B8'],
    /** The day's own line: steel, so that gold on the same line can only mean a fast. */
    up: '#4F6E84',
    /** The line every day's Fajr stands on. */
    line: '#89C2E3',
    /** Words over the night. */
    onNight: '#F5F6F8',
    onNightQuiet: '#A3ABB8',
    sky: {
      morning: [[-18, rgb('#060910')], [-12, rgb('#0A1828')], [-6, rgb('#1D3A54')], [-2.8, rgb('#3A4757')], [-0.6, rgb('#6A5349')], [2, rgb('#26292F')], [7, rgb('#121B26')], [18, rgb('#0F1721')]],
      evening: [[-18, rgb('#060910')], [-9, rgb('#080D16')], [-3, rgb('#0F1826')], [-0.8, rgb('#14202D')], [6, rgb('#101923')], [18, rgb('#0F1721')]],
    },
  },
  light: {
    asleep: ['#A3B5C8', '#6F89A5'],
    up: '#7890AB',
    line: '#C8D3E0',
    onNight: '#F5F6F8',
    onNightQuiet: '#D5DFE9',
    sky: {
      morning: [[-18, rgb('#14283D')], [-12, rgb('#1F3F5E')], [-6, rgb('#5F86A8')], [-2.8, rgb('#C6C6CA')], [-0.6, rgb('#F2DAC8')], [2, rgb('#F8F0EA')], [7, rgb('#F5F5F6')], [18, rgb('#F5F6F8')]],
      evening: [[-18, rgb('#14283D')], [-9, rgb('#203A55')], [-4, rgb('#4F6F8E')], [-0.8, rgb('#A9BBCC')], [1.5, rgb('#EAEEF2')], [5, rgb('#F5F6F8')], [18, rgb('#F5F6F8')]],
    },
  },
} as const satisfies Record<'dark' | 'light', { asleep: [string, string]; up: string; line: string; onNight: string; onNightQuiet: string; sky: SkyPaint }>;
