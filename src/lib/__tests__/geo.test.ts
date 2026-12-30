/** Sunset at this place turns the Hijri date, so a phone placed in the wrong city changes day too early or too late. */
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { deviceLocation, devicePlace, zoneCity } from '@/lib/geo';

function inZone(timeZone: string) {
  jest.spyOn(Intl, 'DateTimeFormat').mockReturnValue({ resolvedOptions: () => ({ timeZone }) } as Intl.DateTimeFormat);
  return deviceLocation();
}

afterEach(() => { jest.restoreAllMocks(); });

describe('deviceLocation', () => {
  // Capitals whose clocks agree with a bigger neighbour's (Dakar with Abidjan, Muscat with Dubai) come
  // first: the tz database's shorter table gives them the neighbour's coordinates.
  it.each([
    ['Africa/Dakar', 14.69, -17.45], ['Africa/Nouakchott', 18.08, -15.98], ['Africa/Mogadishu', 2.04, 45.34],
    ['Asia/Muscat', 23.59, 58.41], ['Asia/Kuwait', 29.37, 47.98], ['Asia/Aden', 12.79, 45.03],
    ['Asia/Kuala_Lumpur', 3.14, 101.69], ['Asia/Jakarta', -6.2, 106.82], ['Europe/Stockholm', 59.33, 18.07],
    ['Europe/Sarajevo', 43.86, 18.41], ['America/New_York', 40.71, -74.01],
    // The old name some phones still report.
    ['Asia/Calcutta', 22.57, 88.36],
  ])('places %s in its own city', (zone, lat, lon) => {
    const place = inZone(zone);
    expect(Math.abs(place.lat - lat)).toBeLessThan(0.5);
    expect(Math.abs(place.lon - lon)).toBeLessThan(0.5);
  });
});

describe('the name of the place', () => {
  it.each([
    ['Europe/Stockholm', 'Stockholm'], ['America/Argentina/Buenos_Aires', 'Buenos Aires'], ['Africa/Dar_es_Salaam', 'Dar es Salaam'],
    ['Asia/Calcutta', 'Kolkata'], ['America/Godthab', 'Nuuk'],
    // Old names that stand for a country or a state have no town to give.
    ['US/Eastern', null], ['Turkey', null], ['Australia/NSW', null],
  ])('%s is %s', (zone, city) => expect(zoneCity(zone)).toBe(city));

  it('says when it is only the fallback', () => {
    inZone('Etc/Unknown');
    expect(devicePlace()).toMatchObject({ city: 'Mecca', known: false });
  });
});
