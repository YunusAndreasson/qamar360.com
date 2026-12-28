import { describe, expect, it } from '@jest/globals';

import { Colors } from '@/constants/theme';
import { skies, skyAt, skySchedule, skyStars } from '@/widgets/sky';

function luminance(hex: string) {
  return [0.2126, 0.7152, 0.0722].reduce((sum, weight, i) => {
    const v = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return sum + weight * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  }, 0);
}

describe('Widget skies', () => {
  it('keeps captions and values legible even at the brightest gradient stop', () => {
    const { text, textSecondary, accent } = Colors.dark;
    for (const { colors } of Object.values(skies)) {
      for (const background of colors) {
        for (const ink of [text, textSecondary, accent]) {
          expect((luminance(ink) + 0.05) / (luminance(background) + 0.05)).toBeGreaterThan(4.5);
        }
      }
    }
  });

  it('follows local sunlight and never forces a sunset in polar summer', () => {
    const now = new Date('2026-03-20T00:00:00Z');
    const changes = skySchedule(now, { lat: 0, lon: 0 });
    expect(changes.slice(0, 9).map(change => change.sky)).toEqual([
      'night', 'blue', 'dawn', 'morning', 'day', 'evening', 'dusk', 'blue', 'night',
    ]);
    expect(skyAt(now, { lat: 0, lon: 180 })).toBe('day');
    const pole = { lat: 89, lon: 0 };
    for (const [month, sky] of [['06', 'day'], ['12', 'night']]) {
      const date = new Date(`2026-${month}-21T12:00:00Z`);
      expect(skySchedule(date, pole)).toEqual([{ date, sky }]);
    }
  });

  it.each([true, false])('brings stars out in place through twilight (wide %p)', wide => {
    const night = skyStars('night', wide);
    const blue = skyStars('blue', wide);
    expect(skyStars('day', wide)).toHaveLength(0);
    expect(skyStars('dusk', wide).length).toBeLessThan(blue.length);
    expect(blue.length).toBeLessThan(night.length);
    for (const star of blue) {
      const match = night.find(s => s.x === star.x && s.y === star.y);
      expect(match?.opacity).toBeGreaterThanOrEqual(star.opacity);
    }
  });
});
