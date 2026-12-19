import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { addDaysISO, localDate, todayLocalISO } from '@/lib/dates';
import { artwork, pruneArtwork, skyArtwork } from '@/widgets/artwork';
import { card } from '@/widgets/card';
import { publish } from '@/widgets/layout';
import { lunarTimeline } from '@/widgets/model';
import { bindWidgets, publishMoon, publishProgress, refreshWidgets } from '@/widgets/publisher';

jest.mock('expo-background-task', () => ({}));
jest.mock('expo-task-manager', () => ({}));
jest.mock('@/lib/geo', () => ({ deviceLocation: () => ({ lat: 59.33, lon: 18.07 }) }));
jest.mock('@/widgets/artwork', () => ({ artwork: jest.fn(), skyArtwork: jest.fn(), pruneArtwork: jest.fn() }));
jest.mock('@/widgets/layout', () => ({ publish: jest.fn() }));
jest.mock('@/lib/web-storage', () => {
  let state: unknown;
  return {
    readStoredJSON: () => state,
    writeStoredJSON: (_key: string, value: unknown) => { state = value; },
  };
});

const day = todayLocalISO();
const user = 'private-account';
const reading = { card: card('today', 'Today', '2 left') };

beforeEach(() => {
  bindWidgets(null);
  bindWidgets(user);
  jest.clearAllMocks();
  jest.mocked(skyArtwork).mockImplementation(async sky => ({ compact: sky + '.png', wide: sky + '-wide.png' }));
  jest.mocked(artwork).mockResolvedValue('file:///ring.png');
});

describe('Widget publishing', () => {
  it.each([0, 0.42, 1])('keeps the lunar date and shares Orbit progress %p only today', async fraction => {
    await publishProgress(user, day, [{ card: card('orbit', 'Month', 'Degrees'), fraction }]);
    const entries = jest.mocked(publish).mock.calls[1]![0];
    expect(entries[0]!.props).toMatchObject({ kind: 'moon', detail: expect.stringContaining('White Days') });
    const drawings = jest.mocked(artwork).mock.calls.slice(1);
    const lunar = lunarTimeline(entries[0]!.date, { lat: 59.33, lon: 18.07 });
    expect(drawings).toHaveLength(lunar.length);
    expect(entries.length).toBeGreaterThan(lunar.length);
    const times = entries.map(entry => entry.date.getTime());
    expect(times).toEqual([...new Set(times)].sort((a, b) => a - b));
    for (const { date } of lunar) expect(times).toContain(date.getTime());
    drawings.forEach(([drawing], index) => {
      expect(drawing.fraction).toBe(todayLocalISO(lunar[index]!.date) === day ? fraction : undefined);
      expect(drawing.phase).toBeDefined();
    });
    jest.clearAllMocks();
    await publishMoon();
    expect(jest.mocked(artwork).mock.calls[0]![0].fraction).toBe(fraction);
    jest.clearAllMocks();
    await publishProgress(user, day, [{ card: card('orbit', 'Orbit', 'No habits') }]);
    expect(jest.mocked(artwork).mock.calls[1]![0].fraction).toBeUndefined();
  });

  it('removes the Moon ring on sign-out and cancels pending personal artwork', async () => {
    await publishProgress(user, day, [{ card: card('orbit', 'Month', '180°'), fraction: 0.5 }]);
    jest.clearAllMocks();
    const pending = publishMoon();
    bindWidgets(null);
    await pending;
    const calls = jest.mocked(publish).mock.calls;
    expect(calls.map(([entries]) => entries[0]!.props.kind)).toEqual(['today', 'orbit', 'moon']);
    expect(calls[2]![0][0]!.props.image).toBeUndefined();
  });

  it('expires at civil midnight and passes only display data', async () => {
    await publishProgress(user, day, [reading]);
    const entries = jest.mocked(publish).mock.calls[0]![0];
    const current = entries[0];
    const expired = entries.filter(entry => todayLocalISO(entry.date) !== day);
    const next = expired[0];
    expect(expired.every(entry => entry.props.value === 'Open app' && !entry.props.image)).toBe(true);
    expect(new Set(expired.map(entry => entry.props.sky?.compact)).size).toBeGreaterThan(1);
    expect(jest.mocked(artwork)).toHaveBeenCalledTimes(1);
    expect(jest.mocked(skyArtwork).mock.calls.length).toBeLessThanOrEqual(7);
    expect(current?.props).toMatchObject({ value: '2 left', image: 'file:///ring.png' });
    expect(JSON.stringify(current)).not.toContain(user);
    expect(next?.date).toEqual(localDate(addDaysISO(day, 1)));
    expect(next?.props.value).toBe('Open app');
    expect(next?.props.image).toBeUndefined();
  });

  it('refreshes cached cards only for their owner and falls back to solid sky', async () => {
    await publishProgress(user, day, [reading]);
    jest.clearAllMocks();
    jest.mocked(skyArtwork).mockRejectedValue(new Error('No image'));
    await refreshWidgets(user);
    const today = jest.mocked(publish).mock.calls.find(([entries]) => entries[0]?.props.kind === 'today');
    expect(today?.[0][0]?.props).toMatchObject({ value: '2 left', sky: { background: expect.any(String) } });
    expect(today?.[0][0]?.props.sky?.compact).toBeUndefined();
    jest.clearAllMocks();
    await refreshWidgets('another');
    expect(JSON.stringify(jest.mocked(publish).mock.calls)).not.toContain('2 left');
  });

  it('clears both personal widgets and discards a pending render on sign-out', async () => {
    const pending = publishProgress(user, day, [reading]);
    bindWidgets(null);
    await pending;
    const calls = jest.mocked(publish).mock.calls;
    expect(calls.map(([entries]) => entries[0]!.props.value)).toEqual(['Sign in', 'Sign in']);
    expect(pruneArtwork).toHaveBeenCalledWith(true);
  });

  it('does not publish an old account or an old day', async () => {
    bindWidgets('new-account');
    jest.clearAllMocks();
    await publishProgress(user, day, [reading]);
    await publishProgress('new-account', addDaysISO(day, -1), [reading]);
    expect(publish).not.toHaveBeenCalled();
  });

  it('publishes the latest edit even if the image cannot be drawn', async () => {
    const old = publishProgress(user, day, [reading]);
    jest.mocked(artwork).mockRejectedValueOnce(new Error('No texture'));
    await publishProgress(user, day, [{ card: card('today', 'Today', 'All done') }]);
    await old;
    expect(publish).toHaveBeenCalledTimes(1);
    expect(jest.mocked(publish).mock.calls[0]![0][0]!.props.value).toBe('All done');
  });
});
