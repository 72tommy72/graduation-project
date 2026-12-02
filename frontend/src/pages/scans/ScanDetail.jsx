import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../api/client.js';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import Icon from '../../components/Icon.jsx';
import { useToast } from '../../components/Toasts.jsx';
import { btnPrimary, Card, ErrorCard, Loading } from '../../components/ui.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { useIsDesktop } from '../../hooks/useIsDesktop.js';
import { dateText, dateTimeText, percent } from '../../lib/format.js';
import { ADVICE, RESULTS, TONES } from '../../lib/results.js';
import { t } from '../../i18n/index.jsx';

/** A saved scan, opened from the history (/history/:id). */
export default function ScanDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const isDesktop = useIsDesktop();
  const [confirming, setConfirming] = useState(false);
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

  const remove = async () => {
    await api(`/scans/${encodeURIComponent(scan.id)}`, { method: 'DELETE' });
    toast(t('Scan deleted.'));
    navigate('/history', { replace: true });
  };

  if (!isDesktop) {
    return (
      <>
        <header className="fixed top-0 w-full z-50 pt-safe bg-surface/80 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.04)]">
          <div className="h-16 px-gutter flex items-center justify-between">
            <div className="flex items-center gap-space-xs">
              <button type="button" onClick={() => navigate(-1)} aria-label={t('Go Back')} className="w-11 h-11 -ms-1 flex items-center justify-center rounded-full text-on-surface hover:bg-surface-container active:scale-95 transition-all">
                <Icon name="arrow_back" className="text-[24px]" />
              </button>
              <h1 className="font-headline-sm text-headline-sm text-on-surface tracking-tight">
                {t('Scan detail')}
              </h1>
            </div>
            <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center">
              <Icon name="person" className="text-on-primary text-[18px]" />
            </div>
          </div>
        </header>
        <main className="flex-1 w-full bg-surface pt-16">
          <div className="flex flex-col w-full relative pb-safe">
            <div className="flex flex-col gap-space-md px-margin pb-28 pt-2">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-space-xs text-on-surface-variant font-label-sm text-label-sm">
                  <Icon name="calendar_today" className="text-[16px] text-primary-container" />
                  <span>
                    {dateTimeText(scan.createdAt)}
                  </span>
                </div>
                <div className="flex items-center gap-1 bg-surface-container-high px-2 py-0.5 rounded-full text-on-surface-variant font-caption text-caption">
                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-secondary" />
                  {' '}
                  <span>
                    {`${t('Scan ID')} #${scan.id.slice(-6).toUpperCase()}`}
                  </span>
                </div>
              </div>
              <div className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm flex flex-col gap-space-sm">
                <div className={`flex items-center gap-space-xs ${tone.soft} ${tone.text} px-3 py-1.5 rounded-full w-fit`}>
                  <Icon name="warning" className={`text-[18px] ${tone.text}`} />
                  <span className="font-label-sm text-label-sm font-semibold tracking-tight">
                    {`${t(result.title)} · ${percent(scan.confidence)}`}
                  </span>
                </div>
                <p className="font-body-md text-body-md text-on-surface leading-snug pt-1">
                  {t(advice.meaning)}
                </p>
                <div className="flex items-center gap-space-xs pt-1 text-on-surface-variant font-caption text-caption">
                  <Icon name="verified_user" className="text-[16px] text-secondary" />
                  <span>
                    {t('Educational model · not a diagnosis')}
                  </span>
                </div>
              </div>
              <div className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm flex flex-col gap-space-md">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-space-xs">
                    <Icon name="analytics" className="text-primary-container text-[20px]" />
                    <h2 className="font-headline-sm text-headline-sm text-on-surface">
                      {t('Model confidence')}
                    </h2>
                  </div>
                  <span className="font-label-sm text-label-sm text-on-surface-variant bg-surface-container px-2 py-0.5 rounded-full">
                    {t('Educational model')}
                  </span>
                </div>
                <div className="flex flex-col gap-space-sm bg-surface-container-low p-space-sm rounded-lg">
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between items-center font-label-sm text-label-sm">
                      <span className="text-on-surface font-semibold flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full ${tone.dot}`} />
                        {' '}
                        {t(RESULTS.anemia.short)}
                      </span>
                      {' '}
                      <span className={`${tone.text} font-semibold`}>
                        {percent(scan.classConfidences?.anemia)}
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-surface-container-highest rounded-full overflow-hidden">
                      <div className={`h-full ${tone.dot} rounded-full`} style={{ width: percent(scan.classConfidences?.anemia) }} />
                    </div>
                  </div>
                  <div className="flex flex-col gap-1 pt-1">
                    <div className="flex justify-between items-center font-label-sm text-label-sm">
                      <span className="text-on-surface-variant flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-surface-tint" />
                        {' '}
                        {t(RESULTS.non_anemia.short)}
                      </span>
                      {' '}
                      <span className="text-on-surface-variant">
                        {percent(scan.classConfidences?.nonAnemia)}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-surface-container-highest rounded-full overflow-hidden">
                      <div className="h-full bg-surface-tint rounded-full opacity-60" style={{ width: percent(scan.classConfidences?.nonAnemia) }} />
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between bg-primary-fixed/30 px-space-sm py-2 rounded-lg">
                  <div className="flex items-center gap-space-xs">
                    <Icon name="check_circle" className="text-secondary text-[20px]" />
                    <span className="font-label-md text-label-md text-on-surface">
                      {t('Inner eyelid detected')}
                    </span>
                  </div>
                  <span className="font-label-md text-label-md font-semibold text-primary">
                    {t('Accepted')}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-space-xs pt-1">
                  <div className="flex flex-col bg-surface-container-low p-2 rounded-lg">
                    <span className="font-caption text-caption text-on-surface-variant">
                      {t('Anemia score')}
                    </span>
                    {' '}
                    <span className={`font-headline-sm text-headline-sm ${tone.text} mt-0.5`}>
                      {percent(scan.classConfidences?.anemia)}
                    </span>
                    {' '}
                    <span className="font-caption text-[11px] text-outline mt-0.5">
                      {t('Model estimate')}
                    </span>
                  </div>
                  <div className="flex flex-col bg-surface-container-low p-2 rounded-lg">
                    <span className="font-caption text-caption text-on-surface-variant">
                      {t('No-anemia score')}
                    </span>
                    {' '}
                    <span className="font-label-md text-label-md text-on-surface mt-0.5 font-semibold">
                      {percent(scan.classConfidences?.nonAnemia)}
                    </span>
                    {' '}
                    <span className="font-caption text-[11px] text-secondary mt-0.5">
                      {t('Model estimate')}
                    </span>
                  </div>
                  <div className="flex flex-col bg-surface-container-low p-2 rounded-lg justify-between">
                    <div>
                      <span className="font-caption text-caption text-on-surface-variant">
                        {t('Result')}
                      </span>
                      {' '}
                      <span className="font-label-md text-label-md text-on-surface block font-semibold">
                        {t(result.short)}
                      </span>
                    </div>
                    <span className="font-caption text-[11px] text-outline">
                      {t('Not a diagnosis')}
                    </span>
                  </div>
                </div>
              </div>
              <div className="bg-surface-container-lowest rounded-xl p-space-md shadow-sm flex flex-col gap-space-md">
                <div className="flex items-center gap-space-xs">
                  <Icon name="medical_services" className="text-primary-container text-[20px]" />
                  <h2 className="font-headline-sm text-headline-sm text-on-surface">
                    {t('Recommended next steps')}
                  </h2>
                </div>
                <div className="flex flex-col gap-space-sm">
                  <div className="flex items-start gap-space-sm p-space-sm rounded-lg bg-surface-container-low">
                    <div className="w-7 h-7 rounded-full bg-secondary-fixed flex items-center justify-center shrink-0 mt-0.5">
                      <Icon name="stethoscope" className="text-on-secondary-fixed text-[18px]" />
                    </div>
                    <div className="flex flex-col">
                      <span className="font-label-md text-label-md text-on-surface font-semibold">
                        {t(advice.steps[0])}
                      </span>
                      {' '}
                      <span className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
                        {t(advice.meaning)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-start gap-space-sm p-space-sm rounded-lg bg-surface-container-low">
                    <div className="w-7 h-7 rounded-full bg-surface-container-highest flex items-center justify-center shrink-0 mt-0.5">
                      <Icon name="update" className="text-on-surface-variant text-[18px]" />
                    </div>
                    <div className="flex flex-col">
                      <span className="font-label-md text-label-md text-on-surface font-semibold">
                        {t('Next step')}
                      </span>
                      {' '}
                      <span className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
                        {t(advice.steps[1])}
                      </span>
                    </div>
                  </div>
                </div>
                <button onClick={() => window.print()} type="button" className="w-full h-11 rounded-lg bg-primary text-on-primary flex items-center justify-center gap-2 font-label-md text-label-md active:scale-95 transition-all shadow-sm">
                  <Icon name="download" className="text-[18px]" />
                  <span>
                    {t('Download summary PDF for doctor')}
                  </span>
                </button>
              </div>
              <div className="bg-surface-container-high rounded-xl p-space-md flex gap-space-sm items-start">
                <Icon name="info" className="text-outline text-[20px] shrink-0 mt-0.5" />
                <p className="font-caption text-caption text-on-surface-variant leading-relaxed">
                  {t(disclaimer)}
                </p>
              </div>
              <div className="flex justify-center pt-2">
                <button onClick={() => setConfirming(true)} data-testid="delete" type="button" className="flex items-center gap-1.5 px-4 py-2 text-error font-label-md text-label-md rounded-lg hover:bg-error-container/30 active:scale-95 transition-all">
                  <Icon name="delete" className="text-[18px]" />
                  <span>
                    {t('Delete this scan')}
                  </span>
                </button>
              </div>
            </div>
            {confirming && (
        <div className="fixed inset-0 z-50 bg-inverse-surface/40 backdrop-blur-sm flex flex-col justify-end transition-opacity duration-300">
              <div className="flex-1 w-full" onClick={() => setConfirming(false)} />
              <div className="bg-surface-container-lowest rounded-t-2xl p-space-lg shadow-xl w-full flex flex-col gap-space-md animate-in slide-in-from-bottom duration-300">
                <div className="w-10 h-1 bg-surface-container-highest rounded-full self-center -mt-2 mb-1" />
                <div className="flex flex-col items-center text-center gap-space-xs">
                  <div className="w-12 h-12 rounded-full bg-error-container text-on-error-container flex items-center justify-center mb-1">
                    <Icon name="delete_forever" className="text-[26px] text-error" />
                  </div>
                  <h3 className="font-headline-md text-headline-md text-on-surface">
                    {t('Delete this scan?')}
                  </h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant px-2 leading-relaxed">
                    {t('This scan from')}
                    {' '}
                    <strong className="text-on-surface font-semibold">
                      {dateText(scan.createdAt)}
                    </strong>
                    {' '}
                    {t('will be permanently removed from your history. This action cannot be undone.')}
                  </p>
                </div>
                <div className="flex flex-col gap-space-xs pt-2">
                  <button onClick={remove} data-testid="confirm" className="w-full h-[52px] rounded-lg bg-error text-on-error flex items-center justify-center gap-2 font-label-md text-label-md font-semibold active:scale-98 transition-transform shadow-sm">
                    <Icon name="delete" className="text-[20px]" />
                    <span>
                      {t('Delete scan')}
                    </span>
                  </button>
                  {' '}
                  <button onClick={() => setConfirming(false)} className="w-full h-11 rounded-lg bg-surface-container text-on-surface flex items-center justify-center font-label-md text-label-md active:scale-98 transition-transform">
                    {t('Cancel')}
                  </button>
                </div>
              </div>
            </div>
            )}
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <div className="flex flex-col w-full">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-space-md mb-space-lg">
              <div className="flex flex-wrap items-center gap-space-sm min-w-0">
                <Link to="/history" className="inline-flex items-center gap-1 font-label-md text-label-md text-primary-container hover:text-primary transition-colors font-medium">
                  <Icon name="arrow_back" className="text-[18px]" />
                  {' '}
                  {t('History')}
                </Link>
                {' '}
                <span className="text-outline-variant font-label-md text-label-md">
                  /
                </span>
                {' '}
                <span className="font-label-md text-label-md text-on-surface font-semibold truncate">
                  {dateTimeText(scan.createdAt)}
                </span>
                {' '}
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-caption text-caption font-medium ms-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-outline" />
                  {' '}
                  {t('Saved screening')}
                </span>
              </div>
              <div className="flex items-center gap-space-sm flex-shrink-0">
                <button onClick={() => window.print()} type="button" className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-[10px] bg-surface-container-lowest text-primary-container font-label-md text-label-md font-medium shadow-sm hover:bg-surface-container-low active:scale-[0.98] transition-all">
                  <Icon name="picture_as_pdf" className="text-[18px]" />
                  {' '}
                  {t('Download report (PDF)')}
                </button>
                {' '}
                <button onClick={() => setConfirming(true)} data-testid="delete" type="button" className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-[10px] bg-error-container/40 text-error font-label-md text-label-md font-medium shadow-sm hover:bg-error-container active:scale-[0.98] transition-all">
                  <Icon name="delete" className="text-[18px]" />
                  {' '}
                  {t('Delete this scan')}
                </button>
              </div>
            </div>
            <div className="relative overflow-hidden rounded-[16px] bg-surface-container-lowest p-space-md lg:p-space-xl shadow-[0_4px_20px_-2px_rgba(99,14,43,0.05),0_2px_6px_-1px_rgba(0,0,0,0.04)] mb-space-lg">
              <div className={`absolute -end-12 -top-12 w-48 h-48 rounded-full ${tone.glow} blur-2xl pointer-events-none`} />
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-space-lg relative z-10">
                <div className="flex items-start gap-space-md max-w-2xl">
                  <div className={`w-12 h-12 rounded-full ${tone.soft} ${tone.text} flex items-center justify-center flex-shrink-0 mt-0.5 shadow-sm`}>
                    <Icon name={tone.icon} className="text-[26px]" />
                  </div>
                  <div className="flex flex-col">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`px-2.5 py-0.5 rounded-full ${tone.soft} ${tone.text} font-caption text-caption font-semibold uppercase tracking-wider`}>
                        {t(tone.attention)}
                      </span>
                      {' '}
                      <span className="font-caption text-caption text-on-surface-variant">
                        {`#${scan.id.slice(-6).toUpperCase()}`}
                      </span>
                    </div>
                    <h1 className="font-headline-lg text-headline-lg text-on-surface font-semibold tracking-tight">
                      {t(result.title)}
                    </h1>
                    <p className="font-body-md text-body-md text-on-surface-variant mt-1">
                      {t('Captured on {date}', { date: dateTimeText(scan.createdAt) })}
                    </p>
                  </div>
                </div>
                <div className={`flex items-center self-start lg:self-center ${tone.soft} px-space-md py-space-sm rounded-xl gap-space-md flex-shrink-0 shadow-sm`}>
                  <div className="relative w-12 h-12 flex items-center justify-center">
                    <svg className="w-12 h-12 -rotate-90" viewBox="0 0 48 48">
                      <circle className={`${tone.ringText} stroke-current`} cx="24" cy="24" fill="none" r="20" strokeWidth="4.5" />
                      <circle className={`${tone.text} stroke-current`} cx="24" cy="24" fill="none" r="20" strokeDasharray="125.6" strokeDashoffset={125.6 * (1 - (scan.confidence ?? 0))} strokeLinecap="round" strokeWidth="4.5" />
                    </svg>
                    {' '}
                    <span className={`absolute font-label-sm text-label-sm font-bold ${tone.text}`}>
                      {percent(scan.confidence)}
                    </span>
                  </div>
                  <div className="flex flex-col">
                    <span className={`font-label-sm text-label-sm uppercase tracking-wide ${tone.text} font-bold`}>
                      {t('Confidence')}
                    </span>
                    {' '}
                    <span className="font-caption text-caption text-on-surface-variant">
                      {t(tone.badge)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg items-start">
              <div className="lg:col-span-7 flex flex-col gap-space-lg">
                <div className="rounded-[16px] bg-surface-container-lowest p-space-md lg:p-space-lg shadow-[0_4px_20px_-2px_rgba(99,14,43,0.05),0_2px_6px_-1px_rgba(0,0,0,0.04)]">
                  <div className="flex items-center justify-between pb-space-sm mb-space-md">
                    <div className="flex items-center gap-2">
                      <Icon name="analytics" className="text-[20px] text-primary-container" />
                      <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                        {t('Model scores')}
                      </h2>
                    </div>
                    <span className="font-caption text-caption text-on-surface-variant">
                      {t('Educational model')}
                    </span>
                  </div>
                  <div className="flex flex-col gap-space-md">
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between font-label-md text-label-md">
                        <span className="font-medium text-on-surface flex items-center gap-1.5">
                          <span className={`w-2.5 h-2.5 rounded-full ${tone.dot}`} />
                          {' '}
                          {t('Anemia')}
                        </span>
                        {' '}
                        <span className={`font-bold ${tone.text}`}>
                          {percent(scan.classConfidences?.anemia)}
                        </span>
                      </div>
                      <div className="h-3 w-full bg-surface-container rounded-full overflow-hidden">
                        <div className={`h-full ${tone.dot} rounded-full transition-all duration-1000 ease-out`} style={{ width: percent(scan.classConfidences?.anemia) }} />
                      </div>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between font-label-md text-label-md">
                        <span className="font-medium text-on-surface flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#1F7A4D]" />
                          {' '}
                          {t('No anemia')}
                        </span>
                        {' '}
                        <span className="font-bold text-[#1F7A4D]">
                          {percent(scan.classConfidences?.nonAnemia)}
                        </span>
                      </div>
                      <div className="h-3 w-full bg-surface-container rounded-full overflow-hidden">
                        <div className="h-full bg-[#1F7A4D] rounded-full transition-all duration-1000 ease-out" style={{ width: percent(scan.classConfidences?.nonAnemia) }} />
                      </div>
                    </div>
                  </div>
                  <div className="mt-space-md pt-space-sm flex items-start gap-2 bg-surface-container-low p-space-sm rounded-[10px]">
                    <Icon name="info" className="text-[16px] text-outline mt-0.5" />
                    <p className="font-caption text-caption text-on-surface-variant leading-relaxed">
                      {t('These scores are the model\'s estimate from the photo. They are not a medical measurement.')}
                    </p>
                  </div>
                </div>
                <div className="rounded-[16px] bg-surface-container-lowest p-space-md lg:p-space-lg shadow-[0_4px_20px_-2px_rgba(99,14,43,0.05),0_2px_6px_-1px_rgba(0,0,0,0.04)]">
                  <div className="flex items-center justify-between pb-space-sm mb-space-md">
                    <div className="flex items-center gap-2">
                      <Icon name="verified" className="text-[20px] text-primary-container" />
                      <h2 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                        {t('Photo check')}
                      </h2>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E8F5E9] text-[#1F7A4D] font-caption text-caption font-semibold">
                      <Icon name="check_circle" className="text-[14px]" />
                      {' '}
                      {t('Photo accepted')}
                    </span>
                  </div>
                  <div className="flex items-center gap-space-sm p-space-sm rounded-[10px] bg-[#E8F5E9]/50 mb-space-md">
                    <div className="w-6 h-6 rounded-full bg-[#1F7A4D] text-white flex items-center justify-center flex-shrink-0">
                      <Icon name="check" className="text-[16px]" />
                    </div>
                    <span className="font-label-md text-label-md text-on-surface font-medium">
                      {t('Inner eyelid detected')}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-space-sm mb-space-md">
                    <div className="bg-surface-container-low p-space-sm rounded-[12px] flex flex-col">
                      <span className="font-caption text-caption text-on-surface-variant flex items-center gap-1">
                        <Icon name="wb_sunny" className="text-[14px]" />
                        {' '}
                        {t('Anemia score')}
                      </span>
                      {' '}
                      <span className="font-headline-sm text-headline-sm font-semibold text-on-surface mt-1">
                        {percent(scan.classConfidences?.anemia)}
                      </span>
                      {' '}
                      <span className="font-caption text-caption text-on-surface-variant">
                        {t('Model estimate')}
                      </span>
                    </div>
                    <div className="bg-surface-container-low p-space-sm rounded-[12px] flex flex-col">
                      <span className="font-caption text-caption text-on-surface-variant flex items-center gap-1">
                        <Icon name="crop_free" className="text-[14px]" />
                        {' '}
                        {t('No-anemia score')}
                      </span>
                      {' '}
                      <span className="font-headline-sm text-headline-sm font-semibold text-on-surface mt-1">
                        {percent(scan.classConfidences?.nonAnemia)}
                      </span>
                      {' '}
                      <span className="font-caption text-caption text-on-surface-variant">
                        {t('Model estimate')}
                      </span>
                    </div>
                    <div className="bg-surface-container-low p-space-sm rounded-[12px] flex flex-col">
                      <span className="font-caption text-caption text-on-surface-variant flex items-center gap-1">
                        <Icon name="center_focus_strong" className="text-[14px]" />
                        {' '}
                        {t('Result')}
                      </span>
                      {' '}
                      <span className="font-headline-sm text-headline-sm font-semibold text-on-surface mt-1">
                        {t(result.short)}
                      </span>
                      {' '}
                      <span className="font-caption text-caption text-on-surface-variant">
                        {t('Not a diagnosis')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="lg:col-span-5 flex flex-col gap-space-lg">
                <div className={`rounded-[16px] ${tone.panel} p-space-md lg:p-space-lg relative overflow-hidden shadow-[0_4px_20px_-2px_rgba(99,14,43,0.05),0_2px_6px_-1px_rgba(0,0,0,0.04)]`}>
                  <div className={`absolute start-0 top-0 bottom-0 w-1.5 ${tone.dot}`} />
                  <div className="ps-2">
                    <div className={`w-10 h-10 rounded-xl ${tone.soft} ${tone.text} flex items-center justify-center mb-space-sm shadow-sm`}>
                      <Icon name="stethoscope" className="text-[24px]" />
                    </div>
                    <span className={`font-caption text-caption font-semibold uppercase tracking-wider ${tone.text}`}>
                      {t('What to do next')}
                    </span>
                    <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold mt-1 mb-2">
                      {t(advice.steps[0])}
                    </h3>
                    <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed mb-space-md">
                      {t(advice.meaning)}
                    </p>
                    <div className="flex flex-col gap-2 pt-space-xs">
                      {advice.steps.slice(1).map((text) => (
                      <div key={text} className="inline-flex items-center justify-between p-space-sm rounded-[10px] bg-surface-container-lowest shadow-sm">
                        <span className="flex items-center gap-2 font-label-md text-label-md text-primary-container font-medium">
                          <Icon name="checklist" className="text-[18px]" />
                          {t(text)}
                        </span>
                      </div>
                    ))}
                    </div>
                  </div>
                </div>
                <div className="rounded-[16px] bg-surface-container-lowest p-space-md lg:p-space-lg shadow-[0_4px_20px_-2px_rgba(99,14,43,0.05),0_2px_6px_-1px_rgba(0,0,0,0.04)]">
                  <h4 className="font-label-md text-label-md font-semibold text-on-surface mb-space-sm">
                    {t('Screening summary')}
                  </h4>
                  <div className="flex flex-col gap-space-sm font-label-sm text-label-sm">
                    <div className="flex items-center justify-between py-1 border-b border-surface-container">
                      <span className="text-on-surface-variant">
                        {t('Result')}
                      </span>
                      {' '}
                      <span className="font-medium text-on-surface">
                        {t(result.short)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1 border-b border-surface-container">
                      <span className="text-on-surface-variant">
                        {t('Confidence')}
                      </span>
                      {' '}
                      <span className="font-medium text-on-surface">
                        {percent(scan.confidence)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1 border-b border-surface-container">
                      <span className="text-on-surface-variant">
                        {t('Saved on')}
                      </span>
                      {' '}
                      <span className="font-medium text-on-surface">
                        {dateTimeText(scan.createdAt)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1">
                      <span className="text-on-surface-variant">
                        {t('Type')}
                      </span>
                      {' '}
                      <span className={`font-semibold ${tone.text}`}>
                        {scan.simulated ? t('Demo (simulated)') : t('Real model')}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="rounded-[16px] bg-[#F5F4F5] p-space-md shadow-sm">
                  <div className="flex items-start gap-space-sm">
                    <Icon name="info" className="text-outline text-[20px] flex-shrink-0 mt-0.5" />
                    <div className="flex flex-col">
                      <span className="font-label-sm text-label-sm font-semibold text-on-surface mb-1">
                        {t('Clinical Disclaimer')}
                      </span>
                      <p className="font-caption text-caption text-on-surface-variant leading-relaxed">
                        {t(disclaimer)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
      </div>
      {confirming && (
        <ConfirmDialog
          title={t('Delete this scan?')}
          body={t("This can't be undone. The result will be removed from your history.")}
          confirmLabel={t('Delete scan')}
          danger
          onConfirm={remove}
          onClose={() => setConfirming(false)}
        />
      )}
    </>
  );
}
