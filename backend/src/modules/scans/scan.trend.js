const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

/*
 * Buckets follow the user's calendar: weeks start on their Monday 00:00 and months on their
 * 1st. Timestamps are converted to "wall-clock" milliseconds (the local date and time written
 * as if it were UTC), bucketed with UTC calendar maths, and bucket boundaries are converted back
 * to real instants with the offset in force at that moment — so daylight-saving changes inside
 * the window (e.g. Africa/Cairo, Europe/*, America/*) do not shift any boundary.
 */

const formatters = new Map();

const formatterFor = (timeZone) => {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
};

/**
 * Canonical name of an IANA time zone ("africa/cairo" → "Africa/Cairo"); also accepts fixed
 * offsets such as "+03:00". Throws a RangeError for unknown zones.
 */
export const resolveTimeZone = (timeZone) => formatterFor(timeZone).resolvedOptions().timeZone;

const ianaOffsetMs = (timeZone, instantMs) => {
  const parts = {};
  for (const { type, value } of formatterFor(timeZone).formatToParts(new Date(instantMs))) {
    parts[type] = value;
  }
  const wallMs = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  );
  return wallMs - Math.floor(instantMs / 1000) * 1000;
};

const formatFixedOffset = (minutes) => {
  if (minutes === 0) return 'UTC';
  const abs = Math.abs(minutes);
  const hh = String(Math.floor(abs / 60)).padStart(2, '0');
  const mm = String(abs % 60).padStart(2, '0');
  return `${minutes < 0 ? '-' : '+'}${hh}:${mm}`;
};

/**
 * @param {{ timeZone?: string, offsetMinutes?: number }} options  An IANA zone (preferred:
 *   handles daylight saving) or a fixed offset in minutes EAST of UTC. Defaults to UTC.
 */
export const createZone = ({ timeZone, offsetMinutes } = {}) => {
  if (timeZone) {
    const name = resolveTimeZone(timeZone);
    const offsetAt = (instantMs) => ianaOffsetMs(name, instantMs);
    return {
      name,
      toWall: (instantMs) => instantMs + offsetAt(instantMs),
      // Local midnight may not exist (clocks jump forward at 00:00) or be ambiguous; the
      // second pass picks the first real instant of that local day.
      toInstant: (wallMs) => {
        const first = offsetAt(wallMs);
        const second = offsetAt(wallMs - first);
        return wallMs - (first === second ? first : second);
      },
    };
  }
  const offset = (offsetMinutes ?? 0) * MINUTE_MS;
  return {
    name: formatFixedOffset(offsetMinutes ?? 0),
    toWall: (instantMs) => instantMs + offset,
    toInstant: (wallMs) => wallMs - offset,
  };
};

const startOfBucket = (wallMs, bucket) => {
  const d = new Date(wallMs);
  if (bucket === 'month') return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  const daysSinceMonday = (d.getUTCDay() + 6) % 7;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - daysSinceMonday);
};

const nextBucket = (wallStartMs, bucket) => {
  const d = new Date(wallStartMs);
  if (bucket === 'week') return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 7);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
};

const round3 = (n) => Math.round(n * 1000) / 1000;

/** Wall-clock start of the first and of the current bucket. */
const windowWall = ({ now, days, bucket, zone }) => {
  const nowWall = zone.toWall(now.getTime());
  return {
    first: startOfBucket(nowWall - days * DAY_MS, bucket),
    last: startOfBucket(nowWall, bucket),
  };
};

/**
 * First instant the query has to cover: the start of the week/month that contains
 * `now - days` (the window is rounded down to whole buckets).
 */
export const trendWindowStart = (options) => new Date(options.zone.toInstant(windowWall(options).first));

/**
 * Groups a user's scans into consecutive week/month buckets covering the last `days` days,
 * including empty buckets (so charts have a continuous x-axis).
 *
 * @param {{ result: string, createdAt: Date, classConfidences?: { anemia?: number } }[]} scans
 * @param {{ now: Date, days: number, bucket: 'week' | 'month', zone: ReturnType<typeof createZone> }} options
 */
export const buildTrend = (scans, { now, days, bucket, zone }) => {
  const { first, last } = windowWall({ now, days, bucket, zone });

  const buckets = new Map();
  for (let start = first; start <= last; start = nextBucket(start, bucket)) {
    buckets.set(start, {
      start,
      total: 0,
      anemia: 0,
      nonAnemia: 0,
      inconclusive: 0,
      confSum: 0,
      confCount: 0,
    });
  }

  for (const scan of scans) {
    const wall = zone.toWall(new Date(scan.createdAt).getTime());
    const point = buckets.get(startOfBucket(wall, bucket));
    if (!point) continue;
    point.total += 1;
    if (scan.result === 'anemia') point.anemia += 1;
    else if (scan.result === 'non_anemia') point.nonAnemia += 1;
    else point.inconclusive += 1;
    const confidence = scan.classConfidences?.anemia;
    if (typeof confidence === 'number') {
      point.confSum += confidence;
      point.confCount += 1;
    }
  }

  const points = [...buckets.values()].map((p) => ({
    start: new Date(zone.toInstant(p.start)),
    end: new Date(zone.toInstant(nextBucket(p.start, bucket))),
    total: p.total,
    anemia: p.anemia,
    nonAnemia: p.nonAnemia,
    inconclusive: p.inconclusive,
    // Mean model probability of "anemia" in the bucket (null when there is no scan).
    averageAnemiaConfidence: p.confCount ? round3(p.confSum / p.confCount) : null,
  }));

  const totals = points.reduce(
    (acc, p) => ({
      total: acc.total + p.total,
      anemia: acc.anemia + p.anemia,
      nonAnemia: acc.nonAnemia + p.nonAnemia,
      inconclusive: acc.inconclusive + p.inconclusive,
    }),
    { total: 0, anemia: 0, nonAnemia: 0, inconclusive: 0 },
  );

  return {
    bucket,
    days,
    timeZone: zone.name,
    from: points[0].start,
    to: points.at(-1).end,
    totals,
    points,
  };
};
