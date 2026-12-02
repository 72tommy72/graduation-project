import { describe, expect, it } from 'vitest';
import {
  buildTrend,
  createZone,
  resolveTimeZone,
  trendWindowStart,
} from '../../src/modules/scans/scan.trend.js';

// Thursday 24 Sep 2026, 21:00 UTC (= Friday 25 Sep 00:00 in Cairo, UTC+3).
const now = new Date('2026-09-24T21:00:00Z');
const utc = createZone();
const fixed = (offsetMinutes) => createZone({ offsetMinutes });
const iana = (timeZone) => createZone({ timeZone });
const scan = (iso, result, anemia = null) => ({
  createdAt: new Date(iso),
  result,
  classConfidences: { anemia },
});
const starts = (trend) => trend.points.map((p) => p.start.toISOString());

describe('buildTrend', () => {
  it('creates continuous Monday-based weekly buckets, including empty ones', () => {
    const trend = buildTrend([], { now, days: 28, bucket: 'week', zone: utc });
    expect(trend.timeZone).toBe('UTC');
    expect(trend.points).toHaveLength(5);
    expect(trend.points[0].start.toISOString()).toBe('2026-08-24T00:00:00.000Z'); // a Monday
    expect(trend.points.at(-1).start.toISOString()).toBe('2026-09-21T00:00:00.000Z');
    expect(trend.to.toISOString()).toBe('2026-09-28T00:00:00.000Z');
    expect(trend.points.every((p) => p.total === 0 && p.averageAnemiaConfidence === null)).toBe(true);
  });

  it('counts results per bucket and averages the anemia probability', () => {
    const trend = buildTrend(
      [
        scan('2026-09-21T08:00:00Z', 'anemia', 0.9),
        scan('2026-09-22T08:00:00Z', 'non_anemia', 0.1),
        scan('2026-09-23T08:00:00Z', 'inconclusive', 0.5),
        scan('2026-09-15T08:00:00Z', 'non_anemia', 0.2),
      ],
      { now, days: 14, bucket: 'week', zone: utc },
    );
    const [previous, current] = trend.points.slice(-2);
    expect(previous).toMatchObject({ total: 1, nonAnemia: 1, averageAnemiaConfidence: 0.2 });
    expect(current).toMatchObject({
      total: 3,
      anemia: 1,
      nonAnemia: 1,
      inconclusive: 1,
      averageAnemiaConfidence: 0.5,
    });
    expect(trend.totals).toEqual({ total: 4, anemia: 1, nonAnemia: 2, inconclusive: 1 });
  });

  it("uses the user's local calendar for bucket boundaries (fixed offsets, both signs)", () => {
    // Sunday 27 Sep 22:30 UTC is already Monday 28 Sep 01:30 in Cairo → next week there.
    const later = new Date('2026-09-27T23:00:00Z');
    const lateScan = [scan('2026-09-27T22:30:00Z', 'anemia', 0.8)];
    const inUtc = buildTrend(lateScan, { now: later, days: 7, bucket: 'week', zone: utc });
    const inCairo = buildTrend(lateScan, { now: later, days: 7, bucket: 'week', zone: fixed(180) });
    expect(inUtc.points.at(-1).total).toBe(1);
    expect(inUtc.points.at(-1).start.toISOString()).toBe('2026-09-21T00:00:00.000Z');
    expect(inCairo.timeZone).toBe('+03:00');
    expect(inCairo.points.at(-1).total).toBe(1);
    expect(inCairo.points.at(-1).start.toISOString()).toBe('2026-09-27T21:00:00.000Z'); // Mon 00:00 Cairo

    // Monday 1 Jun 03:00 UTC is still Sunday 31 May in New York (UTC-4) → previous week and month.
    const early = [scan('2026-06-01T03:00:00Z', 'non_anemia', 0.1)];
    const month = buildTrend(early, { now, days: 150, bucket: 'month', zone: fixed(-240) });
    expect(month.timeZone).toBe('-04:00');
    expect(month.points.find((p) => p.total === 1).start.toISOString()).toBe('2026-05-01T04:00:00.000Z');
  });

  it('supports monthly buckets and ignores scans outside the window', () => {
    const trend = buildTrend(
      [scan('2026-06-10T00:00:00Z', 'anemia', 0.9), scan('2026-09-01T00:00:00Z', 'anemia', 0.7)],
      { now, days: 60, bucket: 'month', zone: utc },
    );
    expect(trend.points.map((p) => p.start.toISOString().slice(0, 7))).toEqual([
      '2026-07',
      '2026-08',
      '2026-09',
    ]);
    expect(trend.totals.total).toBe(1);
  });

  it('computes the query window start consistently with the buckets', () => {
    for (const zone of [utc, fixed(180), fixed(-330), iana('America/New_York'), iana('Africa/Cairo')]) {
      for (const bucket of ['week', 'month']) {
        const options = { now, days: 200, bucket, zone };
        expect(trendWindowStart(options)).toEqual(buildTrend([], options).from);
      }
    }
  });
});

describe('time zones with daylight saving', () => {
  const ny = iana('America/New_York'); // EST (UTC-5) in winter, EDT (UTC-4) from 8 Mar to 1 Nov 2026

  it('keeps every bucket boundary on local midnight across DST changes', () => {
    const monthly = buildTrend([], { now, days: 366, bucket: 'month', zone: ny });
    expect(monthly.timeZone).toBe('America/New_York');
    const byMonth = Object.fromEntries(monthly.points.map((p) => [p.start.toISOString().slice(0, 7), p]));
    expect(byMonth['2026-01'].start.toISOString()).toBe('2026-01-01T05:00:00.000Z'); // EST
    expect(byMonth['2026-07'].start.toISOString()).toBe('2026-07-01T04:00:00.000Z'); // EDT
    expect(byMonth['2026-03'].end.toISOString()).toBe('2026-04-01T04:00:00.000Z');

    // Consecutive buckets always touch, even over the switch.
    for (let i = 1; i < monthly.points.length; i += 1) {
      expect(monthly.points[i].start).toEqual(monthly.points[i - 1].end);
    }
  });

  it('puts winter scans in the right local week and month (a fixed summer offset would not)', () => {
    // Saturday 31 Jan 2026, 23:30 in New York (EST) = 1 Feb 04:30 UTC.
    // Sunday 1 Feb 2026, 23:30 in New York (EST) = 2 Feb 04:30 UTC — still the week of Monday 26 Jan.
    const scans = [
      scan('2026-02-01T04:30:00Z', 'anemia', 0.9),
      scan('2026-02-02T04:30:00Z', 'non_anemia', 0.1),
    ];
    const monthly = buildTrend(scans, { now, days: 300, bucket: 'month', zone: ny });
    const jan = monthly.points.find((p) => p.start.toISOString() === '2026-01-01T05:00:00.000Z');
    const feb = monthly.points.find((p) => p.start.toISOString() === '2026-02-01T05:00:00.000Z');
    expect(jan).toMatchObject({ total: 1, anemia: 1 });
    expect(feb).toMatchObject({ total: 1, nonAnemia: 1 });

    const weekly = buildTrend(scans, { now, days: 300, bucket: 'week', zone: ny });
    const week = weekly.points.find((p) => p.start.toISOString() === '2026-01-26T05:00:00.000Z');
    expect(week.total).toBe(2);

    const summerOffset = buildTrend(scans, { now, days: 300, bucket: 'month', zone: fixed(-240) });
    expect(summerOffset.points.find((p) => p.start.toISOString().startsWith('2026-02')).total).toBe(2);
  });

  it('handles zones whose clocks change at midnight (Cairo)', () => {
    const cairo = iana('Africa/Cairo');
    const weekly = buildTrend([], { now, days: 366, bucket: 'week', zone: cairo });
    for (let i = 1; i < weekly.points.length; i += 1) {
      expect(weekly.points[i].start).toEqual(weekly.points[i - 1].end);
    }
    // Every bucket starts on a Monday, local time, whatever the offset that week.
    const localDay = new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', weekday: 'short' });
    const localHour = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Africa/Cairo',
      hour: 'numeric',
      hourCycle: 'h23',
    });
    for (const p of weekly.points) {
      expect(localDay.format(p.start)).toBe('Mon');
      expect(Number(localHour.format(p.start))).toBe(0);
    }
    expect(new Set(starts(weekly)).size).toBe(weekly.points.length);

    // Local midnight that does not exist (24 Apr 2026: 00:00 → 01:00) maps to the first real
    // instant of that day; after the autumn change (Thu 24:00 → 23:00) Friday starts at 00:00 EET.
    expect(new Date(cairo.toInstant(Date.UTC(2026, 3, 24))).toISOString()).toBe('2026-04-23T22:00:00.000Z');
    expect(new Date(cairo.toInstant(Date.UTC(2026, 9, 30))).toISOString()).toBe('2026-10-29T22:00:00.000Z');
    expect(new Date(cairo.toInstant(Date.UTC(2026, 9, 29))).toISOString()).toBe('2026-10-28T21:00:00.000Z');
  });

  it('resolves canonical zone names and rejects unknown ones', () => {
    expect(resolveTimeZone('africa/cairo')).toBe('Africa/Cairo');
    expect(() => resolveTimeZone('Mars/Olympus')).toThrow(RangeError);
  });
});
