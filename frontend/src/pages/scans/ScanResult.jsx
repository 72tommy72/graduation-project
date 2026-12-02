import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../api/client.js';
import Icon from '../../components/Icon.jsx';
import { useToast } from '../../components/Toasts.jsx';
import { btnPrimary, Card, ErrorCard, Loading } from '../../components/ui.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { useIsDesktop } from '../../hooks/useIsDesktop.js';
import { dateTimeText, percent } from '../../lib/format.js';
import { ADVICE, RESULTS, TONES } from '../../lib/results.js';
import { t } from '../../i18n/index.jsx';

const NEXT_ICONS = ['stethoscope', 'event_repeat', 'health_and_safety'];

/** Shown right after a scan (/results/:id). */
export default function ScanResult() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const isDesktop = useIsDesktop();
  const { data: response, error, retry } = useAsync(() => api(`/scans/${encodeURIComponent(id)}`), [id]);

  if (error) {
    if (![400, 404].includes(error.status)) return <ErrorCard error={error} onRetry={retry} />;
    return (
      <Card>
        <h1 className="text-headline-md mb-2">{t('Scan not found')}</h1>
        <Link to="/history" className={btnPrimary}>{t('Back to history')}</Link>
      </Card>
    );
  }
  if (!response || response.data.scan.id !== id) return <Loading />;

  const { scan, disclaimer } = response.data;
  const result = RESULTS[scan.result];
  const advice = ADVICE[scan.result];
  const tone = TONES[scan.result];

  const share = async () => {
    const text = `${t(result.title)} — ${t('Anemia Check')}`;
    try {
      if (navigator.share) await navigator.share({ title: t('Anemia Check'), text });
      else {
        await navigator.clipboard.writeText(text);
        toast(t('Copied to clipboard.'));
      }
    } catch { /* cancelled */ }
  };

  if (!isDesktop) {
    return (
      <>
        <header className="fixed top-0 w-full z-50 bg-surface/85 backdrop-blur-xl shadow-[0_1px_8px_rgba(99,14,43,0.03)] pt-safe">
          <div className="h-16 px-space-sm flex items-center justify-between">
            <div className="flex items-center gap-space-xs">
              <button type="button" onClick={() => navigate(-1)} aria-label={t('Go back')} className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-surface-container-high transition-colors">
                <Icon name="arrow_back" className="text-on-surface text-[22px]" />
              </button>
              <h1 className="font-headline-sm text-headline-sm text-on-surface tracking-tight truncate max-w-[210px]">
                {t('Scan result')}
              </h1>
            </div>
            <div className="flex items-center gap-space-sm pe-space-xs">
              <button type="button" onClick={() => toast(t(disclaimer))} aria-label={t('Help')} className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-surface-container-high transition-colors">
                <Icon name="help_outline" className="text-on-surface-variant text-[22px]" />
              </button>
              <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center">
                <Icon name="person" className="text-on-primary text-[18px]" />
              </div>
            </div>
          </div>
        </header>
        <main className="flex flex-col relative w-full pt-16 pb-safe px-margin bg-surface flex-grow">
          <div className="flex flex-col w-full pb-space-xl">
            <div className="flex items-center justify-between py-space-xs mb-space-sm">
              <div className="flex items-center gap-space-xs">
                <Icon name="calendar_today" className="text-secondary text-[18px]" />
                <span className="font-label-sm text-label-sm text-on-surface-variant font-medium">
                  {dateTimeText(scan.createdAt)}
                </span>
              </div>
              <div className="flex items-center gap-space-xs">
                <button type="button" onClick={share} aria-label={t('Share assessment result')} className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant active:scale-95 transition-transform">
                  <Icon name="share" className="text-[18px]" />
                </button>
                {' '}
                <button type="button" onClick={() => window.print()} aria-label={t('Download assessment summary')} className="w-9 h-9 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant active:scale-95 transition-transform">
                  <Icon name="download" className="text-[18px]" />
                </button>
              </div>
            </div>
            <div className="w-full bg-surface-container-lowest rounded-xl shadow-sm p-space-md flex flex-col mb-space-md relative overflow-hidden">
              <div className={`absolute -top-12 -end-12 w-44 h-44 rounded-full ${tone.glow} pointer-events-none blur-2xl`} />
              <div className="flex items-start justify-between gap-space-md relative z-10">
                <div className="flex flex-col flex-1 min-w-0">
                  <div className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full ${tone.soft} ${tone.text} w-fit mb-space-xs`}>
                    <Icon name="verified" className="text-[14px]" style={{ fontVariationSettings: '\'FILL\' 1' }} />
                    <span className="font-label-sm text-label-sm font-semibold">
                      {t(tone.risk)}
                    </span>
                  </div>
                  <h2 className="font-headline-md text-headline-md text-on-surface text-balance">
                    {t(result.title)}
                  </h2>
                </div>
                <div className="relative flex items-center justify-center w-16 h-16 shrink-0">
                  <svg className="w-16 h-16 -rotate-90" viewBox="0 0 56 56">
                    <circle cx="28" cy="28" fill="none" r="23" stroke="#f0edee" strokeWidth="4.5" />
                    <circle cx="28" cy="28" fill="none" r="23" stroke={tone.ring} strokeDasharray="144.5" strokeDashoffset={144.5 * (1 - (scan.confidence ?? 0))} strokeLinecap="round" strokeWidth="4.5" />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="font-label-sm text-label-sm font-bold text-on-surface leading-none">
                      {percent(scan.confidence)}
                    </span>
                    {' '}
                    <span className="font-caption text-[9px] text-on-surface-variant leading-none mt-0.5">
                      {t('conf.')}
                    </span>
                  </div>
                </div>
              </div>
              <div className="mt-space-md p-space-sm rounded-lg bg-surface-container-low flex items-center gap-space-sm">
                <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0 bg-surface-container">
                  <div className="w-full h-full flex items-center justify-center text-primary-container">
                    <Icon name="visibility" className="text-[24px]" />
                  </div>
                </div>
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-1">
                    <Icon name="check_circle" className={`${tone.text} text-[16px]`} />
                    <span className="font-label-sm text-label-sm font-medium text-on-surface truncate">
                      {t('Inner eyelid detected')}
                    </span>
                  </div>
                  <span className="font-caption text-caption text-on-surface-variant truncate">
                    {t('Saved to your history')}
                  </span>
                </div>
              </div>
            </div>
            <div className="w-full bg-surface-container-lowest rounded-xl shadow-sm p-space-md mb-space-md">
              <div className="flex items-center gap-space-xs mb-space-xs">
                <div className="w-6 h-6 rounded-full bg-surface-container flex items-center justify-center text-primary-container">
                  <Icon name="upload_file" className="text-[16px]" />
                </div>
                <h3 className="font-headline-sm text-headline-sm text-on-surface">
                  {t('What this means')}
                </h3>
              </div>
              <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed">
                {t(advice.meaning)}
              </p>
            </div>
            <div className="w-full bg-surface-container-lowest rounded-xl shadow-sm p-space-md mb-space-md">
              <div className="flex items-center gap-space-xs mb-space-xs">
                <div className="w-6 h-6 rounded-full bg-surface-container flex items-center justify-center text-secondary">
                  <Icon name="health_and_safety" className="text-[16px]" />
                </div>
                <h3 className="font-headline-sm text-headline-sm text-on-surface">
                  {t('Next steps')}
                </h3>
              </div>
              <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed mb-space-sm">
                {t(advice.steps[0])}
              </p>
              <div className="flex items-center gap-space-sm pt-space-xs">
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container text-on-surface font-label-sm text-label-sm">
                  <Icon name="event_repeat" className="text-[16px] text-secondary" />
                  {' '}
                  {t('Scan again later to follow changes')}
                </div>
              </div>
            </div>
            <div className="w-full rounded-xl p-space-md mb-space-lg bg-[#F1F3F4] text-[#5F6368] flex items-start gap-space-sm">
              <Icon name="info" className="text-[20px] text-[#5F6368] shrink-0 mt-0.5" />
              <p className="font-caption text-caption leading-relaxed text-[#5F6368]">
                {t(disclaimer)}
              </p>
            </div>
            <div className="flex flex-col gap-space-sm mb-space-xl">
              <Link to="/dashboard" className="w-full h-[52px] bg-primary-container text-on-primary rounded-xl font-label-md text-label-md font-semibold flex items-center justify-center shadow-sm active:scale-[0.98] transition-transform">
                {t('Done')}
              </Link>
              {' '}
              <Link to="/scan" className="w-full h-[52px] bg-surface-container-lowest text-primary-container rounded-xl font-label-md text-label-md font-semibold flex items-center justify-center shadow-sm active:scale-[0.98] transition-transform">
                <Icon name="photo_camera" className="text-[18px] mr-1.5" />
                {' '}
                {t('Scan again')}
              </Link>
              <div className="flex justify-center pt-space-xs">
                <Link to="/history" className="inline-flex items-center gap-1 text-primary-container font-label-md text-label-md font-medium hover:underline py-1">
                  <span>
                    {t('View history')}
                  </span>
                  {' '}
                  <Icon name="arrow_forward" className="text-[16px]" />
                </Link>
              </div>
            </div>
              </div>
        </main>
      </>
    );
  }

  return (
    <>
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-space-md mb-space-lg">
        <div className="flex flex-col gap-space-xs">
          <nav aria-label={t("Breadcrumb")} className="flex items-center gap-space-xs text-on-surface-variant font-label-sm text-label-sm">
            <Link to="/history" className="hover:text-primary transition-colors flex items-center gap-1">
              <Icon name="arrow_back" className="text-[16px]" />
              <span>
                {t('History')}
              </span>
            </Link>
            {' '}
            <span className="opacity-40">
              /
            </span>
            {' '}
            <span className="text-on-surface font-medium">
              {dateTimeText(scan.createdAt)}
            </span>
          </nav>
          <h1 className="font-headline-lg text-headline-lg text-on-surface tracking-tight font-semibold">
            {t('Screening report')}
          </h1>
          <p className="font-body-sm text-body-sm text-on-surface-variant">
            {t('Captured on {date}', { date: dateTimeText(scan.createdAt) })}
          </p>
        </div>
        <div className="flex items-center gap-space-sm self-start md:self-auto">
          <button type="button" onClick={share} className="inline-flex items-center gap-space-xs px-3.5 h-[38px] rounded-[10px] bg-surface-container hover:bg-surface-container-high text-on-surface text-label-sm font-label-sm transition-all shadow-sm">
            <Icon name="share" className="text-[18px]" />
            <span>
              {t('Share Report')}
            </span>
          </button>
          {' '}
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-space-xs px-3.5 h-[38px] rounded-[10px] bg-primary-container hover:bg-primary text-on-primary text-label-sm font-label-sm transition-all shadow-sm">
            <Icon name="download" className="text-[18px]" />
            <span>
              {t('Download PDF')}
            </span>
          </button>
        </div>
      </div>
      <section className="bg-surface-container-lowest rounded-[16px] shadow-[0_4px_20px_-2px_rgba(99,14,43,0.05),0_2px_6px_-1px_rgba(0,0,0,0.04)] p-space-xl mb-space-xl relative overflow-hidden">
        <div className="absolute -end-24 -top-24 w-80 h-80 rounded-full bg-secondary-fixed opacity-40 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col gap-space-lg">
          <div className="flex flex-col md:flex-row items-start md:items-center gap-space-lg">
            <div className={`w-16 h-16 rounded-2xl ${tone.soft} flex items-center justify-center flex-shrink-0 shadow-sm`}>
              <Icon name={tone.icon} className={`text-[36px] ${tone.text}`} style={{ fontVariationSettings: '\'FILL\' 1' }} />
            </div>
            <div className="flex flex-col gap-1">
              <div className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full ${tone.soft} ${tone.text} font-label-sm text-label-sm w-fit mb-1 font-semibold`}>
                <span className={`w-2 h-2 rounded-full ${tone.dot} animate-pulse`} />
                {' '}
                {t(tone.badge)}
              </div>
              <h2 className="font-headline-xl text-headline-xl text-on-surface font-semibold tracking-tight">
                {t(result.title)}
              </h2>
              <p className="font-body-md text-body-md text-on-surface-variant max-w-2xl">
                {t(advice.meaning)}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg pt-space-lg bg-surface-container-low rounded-xl p-space-lg">
            <div className="lg:col-span-5 flex flex-col sm:flex-row items-center justify-center gap-space-lg bg-surface-container-lowest p-space-md rounded-[12px] shadow-sm">
              <div className="relative w-36 h-36 flex-shrink-0">
                <svg aria-hidden="true" className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                  <circle cx="60" cy="60" fill="none" r="48" stroke={tone.ringBg} strokeWidth="10" />
                  <circle className="transition-all duration-1000 ease-out" cx="60" cy="60" fill="none" r="48" stroke={tone.ring} strokeDasharray="301.59" strokeDashoffset={301.59 * (1 - (scan.confidence ?? 0))} strokeLinecap="round" strokeWidth="10" />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-headline-lg text-headline-lg font-semibold text-on-surface leading-none">
                    {percent(scan.confidence)}
                  </span>
                  {' '}
                  <span className="font-caption text-caption text-on-surface-variant uppercase tracking-wider font-semibold mt-1">
                    {t('Confidence')}
                  </span>
                </div>
              </div>
              <div className="flex flex-col text-center sm:text-start gap-1">
                <div className={`flex items-center justify-center sm:justify-start gap-1 ${tone.text} font-label-md text-label-md font-semibold`}>
                  <Icon name="verified" className="text-[18px]" />
                  <span>
                    {t((scan.confidence ?? 0) >= 0.8 ? 'High confidence' : 'Moderate confidence')}
                  </span>
                </div>
                <p className="font-caption text-caption text-on-surface-variant leading-relaxed">
                  {t('Estimated from the colour of the inner eyelid in your photo.')}
                </p>
                <span className="font-caption text-caption text-on-surface-variant font-medium mt-1">
                  {t('Educational model · about 80% test accuracy')}
                </span>
              </div>
            </div>
            <div className="lg:col-span-7 flex flex-col justify-between gap-space-md bg-surface-container-lowest p-space-md rounded-[12px] shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full ${tone.soft} ${tone.text} font-label-sm text-label-sm font-semibold`}>
                  <Icon name="check" className="text-[16px]" />
                  <span>
                    {t('Photo check: inner eyelid detected')}
                  </span>
                </div>
                <span className="font-caption text-caption text-on-surface-variant">
                  {t('Saved to your history')}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-space-md pt-space-xs">
                <div className="flex flex-col gap-1 p-space-sm bg-surface-container-low rounded-[10px]">
                  <div className="flex items-center gap-1 text-on-surface-variant">
                    <Icon name="wb_sunny" className="text-[16px]" />
                    <span className="font-caption text-caption font-medium">
                      {t('Anemia score')}
                    </span>
                  </div>
                  <span className="font-label-md text-label-md font-semibold text-on-surface">
                    {percent(scan.classConfidences?.anemia)}
                  </span>
                  {' '}
                  <span className={`font-caption text-caption ${tone.text} font-medium`}>
                    {t('Model estimate')}
                  </span>
                </div>
                <div className="flex flex-col gap-1 p-space-sm bg-surface-container-low rounded-[10px]">
                  <div className="flex items-center gap-1 text-on-surface-variant">
                    <Icon name="crop_free" className="text-[16px]" />
                    <span className="font-caption text-caption font-medium">
                      {t('No-anemia score')}
                    </span>
                  </div>
                  <span className="font-label-md text-label-md font-semibold text-on-surface">
                    {percent(scan.classConfidences?.nonAnemia)}
                  </span>
                  {' '}
                  <span className="font-caption text-caption text-on-surface-variant">
                    {t('Model estimate')}
                  </span>
                </div>
                <div className="flex flex-col gap-1 p-space-sm bg-surface-container-low rounded-[10px]">
                  <div className="flex items-center gap-1 text-on-surface-variant">
                    <Icon name="tune" className="text-[16px]" />
                    <span className="font-caption text-caption font-medium">
                      {t('Result')}
                    </span>
                  </div>
                  <span className="font-label-md text-label-md font-semibold text-on-surface truncate">
                    {t(result.short)}
                  </span>
                  {' '}
                  <span className="font-caption text-caption text-on-surface-variant truncate">
                    {t('Not a diagnosis')}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-space-lg mb-space-lg">
        <article className="bg-surface-container-lowest rounded-[16px] shadow-[0_4px_20px_-2px_rgba(99,14,43,0.05),0_2px_6px_-1px_rgba(0,0,0,0.04)] p-space-lg flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-space-sm mb-space-md">
              <div className="w-9 h-9 rounded-xl bg-primary-fixed flex items-center justify-center text-primary-container flex-shrink-0">
                <Icon name="menu_book" className="text-[20px]" />
              </div>
              <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                {t('What this means')}
              </h3>
            </div>
            <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed">
              {t('It is an estimate from a photo, so it can be wrong. Only a blood test can confirm it.')}
            </p>
          </div>
          <div className="mt-space-lg pt-space-md bg-surface-container-low rounded-[12px] p-space-md flex items-center gap-space-sm">
            <Icon name="monitor_heart" className="text-secondary text-[20px]" />
            <span className="font-caption text-caption text-on-surface font-medium">
              {t('Not a diagnosis. Only a blood test (CBC) can confirm anemia.')}
            </span>
          </div>
        </article>
        <article className="bg-surface-container-lowest rounded-[16px] shadow-[0_4px_20px_-2px_rgba(99,14,43,0.05),0_2px_6px_-1px_rgba(0,0,0,0.04)] p-space-lg flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-space-sm mb-space-md">
              <div className="w-9 h-9 rounded-xl bg-primary-fixed flex items-center justify-center text-primary-container flex-shrink-0">
                <Icon name="checklist" className="text-[20px]" />
              </div>
              <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                {t('Next steps')}
              </h3>
            </div>
            <ul className="flex flex-col gap-space-md">
                  {advice.steps.map((text, i) => {
                    const step = { text, icon: NEXT_ICONS[i % NEXT_ICONS.length] };
                    return (
                    <li key={text} className="flex items-start gap-space-sm">
                              <Icon name={step.icon} className="text-primary-container text-[20px] mt-0.5 shrink-0" />
                                    <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">
                                      {t(step.text)}
                                    </p>
                                  </li>
                    );
                  })}
                </ul>
          </div>
          <div className="mt-space-lg pt-space-md flex items-center justify-between text-on-surface-variant font-label-sm text-label-sm">
            <span>
              {t('Suggested: scan again in a few weeks')}
            </span>
            {' '}
            <button type="button" onClick={() => toast(t('Reminders are not available yet.'))} className="text-primary-container font-semibold hover:underline">
              {t('Set reminder')}
            </button>
          </div>
        </article>
      </div>
      <aside className="bg-surface-container-low rounded-[12px] p-space-md flex items-start gap-space-sm mb-space-lg shadow-sm">
        <Icon name="info" className="text-on-surface-variant text-[20px] flex-shrink-0 mt-0.5" />
        <p className="font-caption text-caption text-on-surface-variant leading-relaxed">
          <strong className="font-semibold text-on-surface">
            {t('Clinical Notice:')}
          </strong>
          {' '}
          {t(disclaimer)}
        </p>
      </aside>
      <div className="flex flex-wrap items-center justify-between gap-space-md mb-space-2xl bg-surface-container-lowest p-space-md rounded-[16px] shadow-[0_4px_20px_-2px_rgba(99,14,43,0.05),0_2px_6px_-1px_rgba(0,0,0,0.04)]">
        <div className="flex flex-wrap items-center gap-space-md">
          <Link to="/dashboard" className="inline-flex items-center justify-center h-[44px] px-5 rounded-[10px] bg-primary-container text-on-primary font-label-md text-label-md font-semibold hover:bg-primary transition-all active:scale-[0.98] shadow-sm">
            <span>
              {t('Back to dashboard')}
            </span>
          </Link>
          <Link to="/scan" className="inline-flex items-center justify-center gap-space-xs h-[44px] px-5 rounded-[10px] bg-surface-container-lowest text-primary-container font-label-md text-label-md font-semibold hover:bg-primary-fixed transition-all active:scale-[0.98] shadow-sm">
            <Icon name="photo_camera" className="text-[20px]" />
            <span>
              {t('New scan')}
            </span>
          </Link>
          <Link to="/history" className="inline-flex items-center gap-1 text-primary-container font-label-md text-label-md font-medium hover:underline px-2 py-1">
            <span>
              {t('View history')}
            </span>
            {' '}
            <Icon name="arrow_forward" className="text-[16px]" />
          </Link>
        </div>
        <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-space-xs h-[44px] px-4 rounded-[10px] bg-surface-container-lowest text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low transition-all font-label-sm text-label-sm shadow-sm">
          <Icon name="picture_as_pdf" className="text-[20px] text-primary-container" />
          <span>
            {t('Download clinical summary (PDF)')}
          </span>
        </button>
      </div>
    </>
  );
}
