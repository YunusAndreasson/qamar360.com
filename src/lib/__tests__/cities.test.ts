import { describe, expect, it } from '@jest/globals';

import { searchCities } from '@/lib/cities';

const first = (query: string) => {
  const city = searchCities(query)[0];
  return city && `${city.name}, ${city.country}`;
};

describe('searchCities', () => {
  it('finds a city typed without its diacritics or capitals', () => {
    expect(first('malmo')).toBe('Malmö, Sweden');
    expect(first('  ISTANBUL ')).toBe('Istanbul, Türkiye');
    expect(first('lodz')).toBe('Łódź, Poland');
  });

  it('knows the two sanctuaries by either name', () => {
    for (const query of ['makkah', 'mecca']) expect(first(query)).toBe('Makkah (Mecca), Saudi Arabia');
    for (const query of ['madinah', 'medina']) expect(searchCities(query).map((c) => c.name)).toContain('Madinah (Medina)');
  });

  it('puts the bigger of two namesakes first', () => {
    expect(first('london')).toBe('London, United Kingdom');
    expect(first('birmingham')).toBe('Birmingham, United Kingdom');
  });

  it('waits for two letters, and never floods the list', () => {
    expect(searchCities('a')).toEqual([]);
    expect(searchCities('san').length).toBeLessThanOrEqual(40);
  });

  it('gives coordinates that are on the earth and near the place', () => {
    const [mumbai] = searchCities('mumbai');
    expect(mumbai!.lat).toBeCloseTo(19.07, 0);
    expect(mumbai!.lon).toBeCloseTo(72.88, 0);
  });
});
