import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import { useAuth } from '../../auth/AuthContext.jsx';
import EyeGuide from '../../components/EyeGuide.jsx';
import Icon from '../../components/Icon.jsx';
import { NoScans } from '../../components/ScanList.jsx';
import { ErrorCard, Loading } from '../../components/ui.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { cx, dateText, dateTimeText, initials, monthYear, percent, timeText } from '../../lib/format.js';
import { t } from '../../i18n/index.jsx';

// Markup follows the Stitch screens "dashboard" (desktop) and "mobile home" (phones).
const PHONE_TIP_IMAGE = 'https://lh3.googleusercontent.com/aida-public/AB6AXuClkznFK74TjRJuzq2yH2e7X1zgGhFkbhb9BhZ7QnA6IUVIvhA8nfAs8nChUFA46tiEfrKAVlDDpzSoSACHa_Ef5RPl9UQFCAgWlcZRb-ehNusBYLsjlc4V9RcchCaBxHa7jV7GTy_Fr2iL2rTF1AitVZ90dh5E9eWPw8CjBOzJ9-xfFkSWqWE6XSTnqGhQEIVoA1JqG4pkacaJTW1VhkJJxAsd5PlwjimbUS8xDxH2Tgxm-IFb2Fp8oQ';
const CARD = 'bg-surface-container-lowest rounded-2xl p-space-lg shadow-[0_4px_20px_-2px_rgba(99,14,43,0.05),0_2px_6px_-1px_rgba(0,0,0,0.04)]';
const LOOK = {
  anemia: { icon: 'error', label: 'Signs of anemia', pill: 'bg-[#FDE8E8] text-[#B3261E]', bar: 'bg-[#B3261E]' },
  non_anemia: { icon: 'check_circle', label: 'No signs of anemia', pill: 'bg-[#E8F5EE] text-[#1F7A4D]', bar: 'bg-[#1F7A4D]' },
  inconclusive: { icon: 'warning', label: 'Inconclusive', pill: 'bg-[#FEF3C7] text-[#B7791F]', bar: 'bg-[#B7791F]' },
};

const greeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return t('Good morning');
  return t(hour < 18 ? 'Good afternoon' : 'Good evening');
};

function Pill({ scan, className }) {
  const look = LOOK[scan.result];
  return (
    <span className="inline-flex items-center gap-1.5 flex-wrap">
      <span className={cx('inline-flex items-center gap-1.5 rounded-full font-medium', look.pill, className)}>
        <Icon name={look.icon} className="text-[16px]" />
        <span>{t(look.label)}</span>
      </span>
      {scan.simulated && <span className="px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant text-caption">{t('Demo result')}</span>}
    </span>
  );
}

/** Smooth line through the number of scans in each week. */
function Sparkline({ values }) {
  const max = Math.max(1, ...values);
  const points = values.map((v, i) => [(i * 160) / Math.max(1, values.length - 1), 24 - (v / max) * 20]);
  const path = points.reduce((d, [x, y], i) => {
    if (!i) return `M${x} ${y}`;
    const [px, py] = points[i - 1];
    const mid = (px + x) / 2;
    return `${d} C${mid} ${py}, ${mid} ${y}, ${x} ${y}`;
  }, '');
  const [endX, endY] = points.at(-1) ?? [0, 24];
  return (
    <svg className="w-full h-7 text-secondary overflow-visible rtl:-scale-x-100" fill="none" viewBox="0 0 160 28" preserveAspectRatio="none" aria-hidden="true">
      <path d={path} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
      <circle cx={endX} cy={endY} fill="currentColor" r="3.5" />
    </svg>
  );
}

const loadDashboard = async () => {
  const tz = encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone);
  const optional = (request) => request.catch(() => null); // extras must not break the page
  const [summary, recent, lastAnemia, clear, weeks, months, half] = await Promise.all([
    api('/scans/summary'),
    api('/scans?limit=5'),
    optional(api('/scans?result=anemia&limit=1')),
    optional(api('/scans?result=non_anemia&limit=1')),
    optional(api(`/scans/trend?days=90&bucket=week&tz=${tz}`)),
    optional(api(`/scans/trend?days=62&bucket=month&tz=${tz}`)),
    optional(api(`/scans/trend?days=183&bucket=month&tz=${tz}`)),
  ]);
  return {
    summary: summary.data,
    recent: recent.data.scans,
    lastAnemia: lastAnemia?.data.scans[0] ?? null,
    clearCount: clear?.meta?.total ?? null,
    weekly: weeks?.data.points.map((p) => p.total) ?? [],
    thisMonth: months?.data.points.at(-1)?.total ?? null,
    halfYear: half?.data.totals.anemia ?? null,
  };
};

export default function Dashboard() {
  const { user } = useAuth();
  const { data, loading, error, retry } = useAsync(loadDashboard, []);
  const [banner, setBanner] = useState(true);
  const [guide, setGuide] = useState(false);

  if (error) return <ErrorCard error={error} onRetry={retry} />;
  if (loading || !data) return <Loading />;

  const { summary, recent, lastAnemia, clearCount, weekly, thisMonth, halfYear } = data;
  const latest = summary.latestScan;
  const total = summary.totalScans;
  const clearShare = total && clearCount !== null ? percent(clearCount / total) : null;
  const hello = t('{greeting}, {name}', { greeting: greeting(), name: user.userName.split(' ')[0] });
  const showBanner = banner && !user.healthProfileComplete;
  const anemiaChance = latest?.classConfidences?.anemia;

  return (
    <>
      {/* ───────────── Desktop ───────────── */}
      <div className="hidden lg:flex flex-col w-full gap-space-lg">
        <div className="flex flex-row items-end justify-between gap-space-sm">
          <div>
            <div className="flex items-center gap-space-xs text-on-surface-variant text-label-sm mb-1 uppercase tracking-wider">
              <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
              {t('Personal Dashboard • Clinical Telemetry')}
            </div>
            <h1 className="text-headline-lg text-on-surface font-semibold tracking-tight">{hello}</h1>
            <p className="text-body-md text-on-surface-variant mt-1">{t('Here is your recent conjunctival screening summary and vascular trends.')}</p>
          </div>
          <span className="shrink-0 text-caption text-on-surface-variant bg-surface-container-high px-3 py-1.5 rounded-full flex items-center gap-1.5">
            <Icon name="verified" className="text-[16px] text-primary-container" />
            {t('Educational model • about 80% test accuracy')}
          </span>
        </div>

        {showBanner && (
          <div className="w-full bg-[#FEF9E7] rounded-xl p-space-md flex items-center justify-between gap-space-md relative overflow-hidden shadow-[0_4px_20px_-2px_rgba(99,14,43,0.04)]">
            <div className="absolute -start-1 top-0 bottom-0 w-1.5 bg-[#B7791F]" />
            <div className="flex items-center gap-space-md min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#F5D77F]/40 flex items-center justify-center shrink-0 text-[#B7791F]">
                <Icon name="info" className="text-[22px]" />
              </div>
              <div className="min-w-0">
                <span className="text-label-sm font-semibold text-[#8B580D] uppercase tracking-wide">{t('Optimization Available')}</span>
                <p className="text-body-sm text-[#4A3B1C] mt-0.5">
                  <span className="font-medium text-[#1B1B1C]">{t('Complete your health profile for better context')}</span> — {t('Adding your dietary habits and baseline improves result calibration.')}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-space-sm shrink-0">
              <Link to="/onboarding/1" className="px-3.5 py-1.5 rounded-[10px] bg-[#B7791F] text-white text-label-md hover:bg-[#976014] shadow-sm">{t('Complete profile')}</Link>
              <button type="button" aria-label={t('Dismiss banner')} onClick={() => setBanner(false)} className="w-8 h-8 rounded-[10px] text-[#8B580D] hover:bg-[#F5D77F]/50 flex items-center justify-center">
                <Icon name="close" className="text-[18px]" />
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-space-lg">
          <div className={cx(CARD, 'flex flex-col justify-between')}>
            <div className="flex flex-col gap-space-xs">
              <div className="flex items-center justify-between">
                <span className="text-label-md text-on-surface-variant">{t('Latest result')}</span>
                <Icon name="monitor_heart" className="text-primary-container text-[20px]" />
              </div>
              {latest ? (
                <>
                  <span className="text-caption text-on-surface-variant">{dateTimeText(latest.createdAt)}</span>
                  <div className="mt-space-sm"><Pill scan={latest} className="px-3 py-1 text-label-md" /></div>
                  <div className="mt-space-sm flex items-center justify-between bg-surface-container-low rounded-xl px-3 py-2">
                    <span className="text-body-sm text-on-surface-variant">{t('Confidence')}</span>
                    <div className="flex items-center gap-2">
                      <div className="w-16 h-2 bg-outline-variant/30 rounded-full overflow-hidden">
                        <div className={cx('h-full rounded-full', LOOK[latest.result].bar)} style={{ width: `${(latest.confidence ?? 0) * 100}%` }} />
                      </div>
                      <span className="text-label-sm font-semibold text-on-surface">{percent(latest.confidence)}</span>
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-on-surface-variant mt-space-sm">{t('Nothing yet')}</p>
              )}
            </div>
            {latest && (
              <div className="pt-space-md mt-space-sm">
                <Link to={`/history/${latest.id}`} className="inline-flex items-center gap-1 text-primary-container text-label-md hover:text-primary">
                  <span>{t('View details')}</span>
                  <Icon name="arrow_forward" className="text-[16px]" />
                </Link>
              </div>
            )}
          </div>

          <div className={cx(CARD, 'flex flex-col justify-between')}>
            <div className="flex flex-col gap-space-xs">
              <div className="flex items-center justify-between">
                <span className="text-label-md text-on-surface-variant">{t('Total scans')}</span>
                <Icon name="dataset" className="text-on-surface-variant text-[20px]" />
              </div>
              <div className="flex items-baseline gap-space-sm mt-1">
                <span className="text-headline-xl text-on-surface tracking-tight">{total}</span>
                <span className="text-body-sm text-on-surface-variant">{t('recorded')}</span>
              </div>
              <span className="text-caption text-on-surface-variant">{t('Active since {date}', { date: monthYear(user.createdAt) })}</span>
              {thisMonth !== null && (
                <div className="mt-space-md bg-surface-container-low rounded-xl p-2.5 flex items-center justify-between">
                  <span className="text-body-sm text-on-surface-variant">{t('Cadence')}</span>
                  <span className="text-label-sm text-primary-container font-semibold bg-primary-fixed px-2 py-0.5 rounded-full">{t('{count} scans this month', { count: thisMonth })}</span>
                </div>
              )}
            </div>
            <div className="pt-space-md mt-space-xs">{weekly.length > 1 && <Sparkline values={weekly} />}</div>
          </div>

          <div className={cx(CARD, 'flex flex-col justify-between')}>
            <div className="flex flex-col gap-space-xs">
              <div className="flex items-center justify-between">
                <span className="text-label-md text-on-surface-variant">{t('Anemia results')}</span>
                <Icon name="warning" className="text-secondary text-[20px]" />
              </div>
              <div className="flex items-baseline gap-space-sm mt-1">
                <span className="text-headline-xl text-on-surface tracking-tight">{summary.anemiaResults}</span>
                <span className="text-body-sm text-on-surface-variant">{t('total flagged')}</span>
              </div>
              <span className="text-caption text-on-surface-variant">{t('Flagged for clinical follow-up')}</span>
              {lastAnemia && (
                <div className="mt-space-md">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FDF2F2] text-[#B3261E] text-caption font-medium">
                    <Icon name="event" className="text-[15px]" />
                    <span>{t('Last detected {date}', { date: dateText(lastAnemia.createdAt) })}</span>
                  </div>
                </div>
              )}
            </div>
            <div className="pt-space-md mt-space-sm flex items-center justify-between">
              <span className="text-caption text-on-surface-variant">{clearShare ? t('{value} of scans show no signs', { value: clearShare }) : ''}</span>
              <span className="w-2 h-2 rounded-full bg-[#B3261E]" />
            </div>
          </div>
        </div>

        <div className="w-full bg-gradient-to-r rtl:bg-gradient-to-l from-[#F5E6EA] via-surface-container-lowest to-[#F5E6EA]/50 rounded-2xl p-space-lg flex flex-row items-center justify-between gap-space-lg relative overflow-hidden shadow-[0_4px_20px_-2px_rgba(99,14,43,0.06)]">
          <div className="absolute -end-16 -top-16 w-56 h-56 bg-primary-fixed/30 rounded-full blur-2xl pointer-events-none" />
          <div className="flex items-center gap-space-lg relative z-10">
            <div className="w-14 h-14 rounded-2xl bg-primary-container text-on-primary flex items-center justify-center shrink-0 shadow-md">
              <Icon name="add_a_photo" className="text-[30px]" />
            </div>
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <h2 className="text-headline-sm text-on-surface">{t('Start a new scan')}</h2>
                <span className="px-2 py-0.5 rounded-full bg-primary-fixed text-primary-container text-label-sm font-semibold">{t('Fast Protocol')}</span>
              </div>
              <p className="text-body-md text-on-surface-variant mt-1 max-w-2xl">{t('Takes about 10 seconds. Check palpebral conjunctival pallor with your laptop camera or upload a clear photo.')}</p>
            </div>
          </div>
          <Link to="/scan" className="shrink-0 relative z-10 h-[44px] px-5 rounded-[10px] bg-primary-container hover:bg-primary text-on-primary text-label-md shadow-sm flex items-center justify-center gap-2 active:scale-95 transition-all">
            <Icon name="photo_camera" className="text-[20px]" />
            <span>{t('New scan')}</span>
          </Link>
        </div>

        <div className="grid grid-cols-12 gap-space-lg items-start">
          <div className="col-span-7">
            {recent.length ? (
              <div className={cx(CARD, 'flex flex-col')}>
                <div className="flex items-center justify-between pb-space-sm mb-space-sm">
                  <div>
                    <h3 className="text-headline-sm text-on-surface">{t('Recent scans')}</h3>
                    <p className="text-caption text-on-surface-variant mt-0.5">{t('Chronological record of optical conjunctival exams')}</p>
                  </div>
                  <Link to="/history" className="text-label-md text-primary-container hover:text-primary flex items-center gap-1">
                    <span>{t('See all history')}</span>
                    <Icon name="arrow_forward" className="text-[16px]" />
                  </Link>
                </div>
                <div className="flex flex-col gap-2">
                  {recent.map((scan) => (
                    <div key={scan.id} className="flex items-center justify-between p-3 rounded-xl bg-surface hover:bg-surface-container-low transition-colors">
                      <div className="flex flex-col min-w-0 pe-2">
                        <span className="text-label-md font-semibold text-on-surface whitespace-nowrap">{dateText(scan.createdAt)}</span>
                        <span className="text-caption text-on-surface-variant">{timeText(scan.createdAt)}</span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <Pill scan={scan} className="px-2.5 py-1 text-label-sm" />
                        <span className="text-caption text-on-surface-variant min-w-[70px] text-end">{scan.confidence === null ? '' : t('Conf: {value}', { value: percent(scan.confidence) })}</span>
                        <Link to={`/history/${scan.id}`} className="px-2.5 py-1 text-primary-container text-label-md font-semibold hover:bg-primary-fixed/40 rounded-lg">{t('View')}</Link>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-space-md pt-space-sm flex items-center justify-between text-on-surface-variant text-caption">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#1F7A4D]" />
                    {t('Your records are private to your account')}
                  </span>
                  <span>{t('Showing {shown} of {total} records', { shown: recent.length, total })}</span>
                </div>
              </div>
            ) : (
              <NoScans />
            )}
          </div>

          <div className={cx(CARD, 'col-span-5 flex flex-col justify-between')}>
            <div>
              <div className="flex items-center justify-between mb-space-xs">
                <h3 className="text-headline-sm text-on-surface">{t('How to take a good photo')}</h3>
                <Icon name="center_focus_strong" className="text-secondary text-[20px]" />
              </div>
              <p className="text-caption text-on-surface-variant">{t('Accuracy depends on proper eye conjunctiva exposure.')}</p>
              <div className="w-full mt-space-md bg-surface-container-low rounded-xl p-4 flex flex-col items-center justify-center overflow-hidden">
                <div className="w-full max-w-[280px] h-[140px] flex items-center justify-center">
                  <EyeGuide />
                </div>
                <span className="mt-2 text-caption text-[#1F7A4D] font-medium flex items-center gap-1">
                  <Icon name="check" className="text-[15px]" />
                  {t('Alignment Target: Palpebral Conjunctiva')}
                </span>
              </div>
              <ol className="flex flex-col gap-space-sm mt-space-md">
                {[
                  <>{t('Use bright, diffuse daylight or warm indoor light')} <span className="text-on-surface-variant">{t('(avoid direct flash glare).')}</span></>,
                  t('Gently rest a clean finger beneath your eye and roll down the lower lid.'),
                  t('Keep camera 10–15 cm away and hold steady until the reticle turns green.'),
                ].map((tip, i) => (
                  <li key={i} className="flex items-start gap-space-sm">
                    <span className="w-6 h-6 rounded-full bg-primary-fixed text-primary-container text-label-sm font-semibold flex items-center justify-center shrink-0 mt-0.5">{i + 1}</span>
                    <p className="text-body-sm text-on-surface">{tip}</p>
                  </li>
                ))}
              </ol>
            </div>
            <div className="mt-space-md pt-space-sm flex items-center justify-between">
              <span className="text-caption text-on-surface-variant italic">{t('Non-invasive optical screening protocol.')}</span>
              <Link to="/" className="text-primary-container text-label-sm font-medium hover:underline flex items-center gap-1">
                <span>{t('Full manual')}</span>
                <Icon name="open_in_new" className="text-[14px]" />
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* ───────────── Phones ───────────── */}
      <div className="lg:hidden flex flex-col w-full gap-space-md">
        <section className="flex items-center justify-between pt-1">
          <div className="flex flex-col">
            <span className="text-label-sm text-on-surface-variant flex items-center gap-1">
              <span className="inline-block w-2 h-2 rounded-full bg-secondary" />
              {t('Daily health monitor')}
            </span>
            <h2 className="text-headline-md text-on-surface mt-0.5">{hello}</h2>
          </div>
          <div className="w-11 h-11 shrink-0 rounded-full bg-primary-fixed flex items-center justify-center shadow-sm">
            <span className="text-headline-sm text-primary-container">{initials(user.userName)}</span>
          </div>
        </section>

        {showBanner && (
          <div className="w-full bg-amber-50 rounded-xl p-space-md shadow-sm flex items-start gap-3">
            <div className="w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center shrink-0 mt-0.5 text-amber-800">
              <Icon name="priority_high" className="text-[18px]" />
            </div>
            <div className="flex flex-col min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <h3 className="text-label-md text-amber-950 font-semibold truncate">{t('Complete your health profile')}</h3>
                <span className="text-caption text-amber-700 font-medium shrink-0">{t('1 step')}</span>
              </div>
              <p className="text-body-sm text-amber-900/80 mt-0.5">{t('Baseline hemoglobin range and dietary factors improve screening precision.')}</p>
              <Link to="/onboarding/1" className="text-label-sm text-amber-950 font-semibold inline-flex items-center gap-1 mt-2 hover:underline">
                <span>{t('Add details for more accurate calibration')}</span>
                <Icon name="arrow_forward" className="text-[14px]" />
              </Link>
            </div>
          </div>
        )}

        <Link to="/scan" className="group relative w-full bg-primary-container text-on-primary rounded-xl p-space-lg shadow-md active:scale-[0.99] transition-transform overflow-hidden flex items-center justify-between">
          <div className="absolute -end-6 -bottom-6 w-32 h-32 rounded-full bg-white/5 pointer-events-none blur-xl" />
          <div className="flex items-center gap-space-md z-10">
            <div className="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center shrink-0 text-white shadow-inner">
              <Icon name="photo_camera" className="text-[26px]" />
            </div>
            <div className="flex flex-col">
              <span className="text-headline-sm text-white">{t('Start a new scan')}</span>
              <span className="text-body-sm text-primary-fixed-dim">{t('Check conjunctival pallor in 10s')}</span>
            </div>
          </div>
          <div className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center text-white z-10 shrink-0">
            <Icon name="chevron_right" className="text-[20px]" />
          </div>
        </Link>

        <div className="w-full bg-surface-container-lowest rounded-xl p-space-md shadow-sm flex flex-col gap-space-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Icon name="verified_user" className="text-primary-container text-[18px]" />
              <span className="text-headline-sm text-on-surface">{t('Latest result')}</span>
            </div>
            {latest && <span className="text-caption text-on-surface-variant">{dateTimeText(latest.createdAt)}</span>}
          </div>
          {latest ? (
            <>
              <div className="flex items-center justify-between gap-2 bg-surface-container-low rounded-lg p-space-sm mt-1">
                <Pill scan={latest} className="px-2.5 py-1 text-label-sm" />
                <div className="flex items-center gap-1 bg-surface-container-lowest px-2 py-1 rounded-full shrink-0">
                  <Icon name="insights" className="text-emerald-600 text-[14px]" />
                  <span className="text-label-sm text-on-surface font-semibold">{percent(latest.confidence)}</span>
                  <span className="text-caption text-on-surface-variant">{t('conf.')}</span>
                </div>
              </div>
              {typeof anemiaChance === 'number' && (
                <div className="flex flex-col gap-1.5 pt-1">
                  <div className="flex justify-between items-center text-on-surface-variant">
                    <span className="text-caption">{t('Model anemia score')}</span>
                    <span className="text-label-sm font-semibold">{percent(anemiaChance)}</span>
                  </div>
                  {/* Red on the left (likely anemia) to green on the right, as in the design. */}
                  <div dir="ltr" className="relative w-full h-2 rounded-full overflow-hidden flex">
                    <div className="h-full bg-rose-300 w-1/4" />
                    <div className="h-full bg-amber-300 w-1/4" />
                    <div className="h-full bg-emerald-500 w-1/2" />
                    <div className="absolute top-0 bottom-0 w-1.5 -ml-[3px] bg-white rounded-full" style={{ left: `${(1 - anemiaChance) * 100}%` }} />
                  </div>
                </div>
              )}
              <div className="pt-2 flex items-center justify-between">
                <span className="text-caption text-on-surface-variant flex items-center gap-1">
                  <Icon name="wb_sunny" className="text-[14px]" /> {t('Educational model')}
                </span>
                <Link to={`/history/${latest.id}`} className="text-label-md text-primary-container font-semibold flex items-center gap-1 hover:underline">
                  <span>{t('View details')}</span>
                  <Icon name="arrow_forward" className="text-[16px]" />
                </Link>
              </div>
            </>
          ) : (
            <p className="text-on-surface-variant">{t('Nothing yet')}</p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-space-sm">
          <div className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-label-sm text-on-surface-variant">{t('Total scans')}</span>
              <div className="w-7 h-7 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant">
                <Icon name="history" className="text-[16px]" />
              </div>
            </div>
            <div className="flex items-baseline gap-1.5 mt-3">
              <span className="text-headline-lg text-on-surface font-bold">{total}</span>
              {thisMonth > 0 && (
                <span className="text-caption text-emerald-700 font-medium flex items-center gap-0.5">
                  <Icon name="trending_up" className="text-[12px]" />
                  {t('+{count} this mo', { count: thisMonth })}
                </span>
              )}
            </div>
            <span className="text-caption text-on-surface-variant mt-1">{t('Screening frequency: Normal')}</span>
          </div>
          <div className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-label-sm text-on-surface-variant">{t('Anemia results')}</span>
              <div className="w-7 h-7 rounded-full bg-error-container/50 flex items-center justify-center text-primary-container">
                <Icon name="medical_services" className="text-[16px]" />
              </div>
            </div>
            <div className="flex items-baseline gap-1.5 mt-3">
              <span className="text-headline-lg text-on-surface font-bold">{halfYear ?? summary.anemiaResults}</span>
              <span className="text-caption text-on-surface-variant">{t('in 6 months')}</span>
            </div>
            <span className="text-caption text-secondary font-medium mt-1">{lastAnemia ? t('Last detected {date}', { date: dateText(lastAnemia.createdAt) }) : ''}</span>
          </div>
        </div>

        <div className="w-full bg-surface-container-lowest rounded-xl p-space-md shadow-sm flex flex-col gap-space-sm">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-full bg-tertiary-fixed flex items-center justify-center text-tertiary">
              <Icon name="tips_and_updates" className="text-[16px]" />
            </div>
            <h3 className="text-headline-sm text-on-surface">{t('How to take a good photo')}</h3>
          </div>
          <div className="flex items-start gap-3 mt-1">
            <div className="relative w-20 h-20 rounded-lg overflow-hidden shrink-0 bg-surface-container">
              {/* Picture from the design; hidden if it cannot be loaded. */}
              <img className="w-full h-full object-cover" alt="" src={PHONE_TIP_IMAGE} onError={(e) => { e.currentTarget.style.display = 'none'; }} />
              <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent flex items-end p-1">
                <span className="text-[10px] text-white font-medium">{t('Step guide')}</span>
              </div>
            </div>
            <div className="flex flex-col justify-center flex-1">
              <p className="text-body-sm text-on-surface-variant leading-relaxed">{t('Find natural daylight and pull down the lower eyelid gently so the pink conjunctiva is visible.')}</p>
              <button type="button" aria-expanded={guide} onClick={() => setGuide(!guide)} className="self-start mt-2 text-primary-container text-label-sm font-semibold flex items-center gap-1 hover:underline">
                <Icon name="play_circle" className="text-[14px]" />
                {t('Quick video guide')}
              </button>
            </div>
          </div>
        </div>

        {guide && (
          <div className="w-full bg-primary-fixed/30 rounded-xl p-space-md shadow-inner flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-label-md text-primary-container font-semibold">{t('3-Step Best Practices')}</span>
              <button type="button" aria-label={t('Close')} onClick={() => setGuide(false)} className="text-on-surface-variant hover:text-on-surface flex">
                <Icon name="close" className="text-[18px]" />
              </button>
            </div>
            <ul className="text-body-sm text-on-surface flex flex-col gap-1.5">
              {[
                'Face an open window; avoid direct sun glare or fluorescent backlighting.',
                'Rest your index finger below lower lashes and pull gently downward.',
                'Hold camera 15-20cm away until alignment reticle lights green.',
              ].map((step, i) => (
                <li key={step} className="flex items-center gap-2">
                  <span className="w-4 h-4 rounded-full bg-primary-container text-white text-[10px] flex items-center justify-center shrink-0">{i + 1}</span>
                  {t(step)}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </>
  );
}
