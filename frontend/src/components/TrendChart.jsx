import { percent } from '../lib/format.js';
import { RESULTS } from '../lib/results.js';
import { getLocale, t } from '../i18n/index.jsx';

const PARTS = [['nonAnemia', 'non_anemia'], ['anemia', 'anemia'], ['inconclusive', 'inconclusive']];

/** Stacked bars: how many scans of each result per week or month. */
export default function TrendChart({ trend }) {
  const max = Math.max(1, ...trend.points.map((p) => p.total));
  const options = trend.bucket === 'month' ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' };
  const label = (point) => new Intl.DateTimeFormat(getLocale(), options).format(new Date(point.start));
  const every = Math.ceil(trend.points.length / 6);
  const { total, anemia, nonAnemia, inconclusive } = trend.totals;

  return (
    <>
      <div className="flex items-end gap-1 h-40" role="img" aria-label={t('{total} scans: {anemia} anemia, {nonAnemia} no signs, {inconclusive} inconclusive', { total, anemia, nonAnemia, inconclusive })}>
        {trend.points.map((p) => (
          <div
            key={p.start}
            className="flex-1 h-full flex flex-col-reverse items-stretch gap-px"
            title={
              t('{date}: {nonAnemia} no signs, {anemia} anemia, {inconclusive} inconclusive', { date: label(p), nonAnemia: p.nonAnemia, anemia: p.anemia, inconclusive: p.inconclusive }) +
              (p.averageAnemiaConfidence === null ? '' : t(', average anemia probability {value}', { value: percent(p.averageAnemiaConfidence) }))
            }
          >
            {p.total === 0 && <div className="h-px bg-outline-variant" />}
            {PARTS.map(([key, result]) => p[key] > 0 && <div key={key} className="rounded-sm" style={{ height: `${(p[key] / max) * 100}%`, background: RESULTS[result].bar }} />)}
          </div>
        ))}
      </div>
      <div className="flex gap-1 mt-1">
        {trend.points.map((p, i) => (
          <span key={p.start} className="flex-1 text-[10px] text-on-surface-variant whitespace-nowrap">
            {i % every === 0 ? label(p) : ''}
          </span>
        ))}
      </div>
      <div className="flex flex-wrap gap-4 mt-3">
        {PARTS.map(([, result]) => (
          <span key={result} className="flex items-center gap-1.5 text-caption">
            <span className="w-3 h-3 rounded-sm" style={{ background: RESULTS[result].bar }} />
            {t(RESULTS[result].short)}
          </span>
        ))}
      </div>
    </>
  );
}
