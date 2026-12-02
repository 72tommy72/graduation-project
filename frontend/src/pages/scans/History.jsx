import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client.js';
import Icon from '../../components/Icon.jsx';
import { NoScans, ScanRow } from '../../components/ScanList.jsx';
import TrendChart from '../../components/TrendChart.jsx';
import { btnPrimary, btnSoft, Card, ErrorCard, Loading, PageHeader, ResultPill } from '../../components/ui.jsx';
import { useAction } from '../../hooks/useAction.js';
import { useAsync } from '../../hooks/useAsync.js';
import { exportHistoryCsv } from '../../lib/csv.js';
import { cx, dateTimeText } from '../../lib/format.js';
import { RESULTS } from '../../lib/results.js';
import { t } from '../../i18n/index.jsx';

const link = (result, page = 1) => `/history?${new URLSearchParams({ ...(result && { result }), ...(page > 1 && { page }) })}`;
const selectClass = 'h-9 rounded-lg bg-surface-container-low text-label-sm';

function Trend() {
  const [bucket, setBucket] = useState('week');
  const [days, setDays] = useState('90');
  const { data, error } = useAsync(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return api(`/scans/trend?${new URLSearchParams({ days, bucket, tz })}`);
  }, [days, bucket]);

  return (
    <Card>
      <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
        <h2 className="text-headline-sm">{t('Results over time')}</h2>
        <div className="flex gap-2 no-print">
          <select aria-label={t('Group by')} value={bucket} onChange={(e) => setBucket(e.target.value)} className={selectClass}>
            <option value="week">{t('Weeks')}</option>
            <option value="month">{t('Months')}</option>
          </select>
          <select aria-label={t('Period')} value={days} onChange={(e) => setDays(e.target.value)} className={selectClass}>
            <option value="90">{t('Last 90 days')}</option>
            <option value="183">{t('Last 6 months')}</option>
            <option value="366">{t('Last 12 months')}</option>
          </select>
        </div>
      </div>
      <div className="overflow-hidden">
        {error && t('The chart could not be loaded.')}
        {!error && (data ? <TrendChart trend={data.data} /> : t('Loading…'))}
      </div>
    </Card>
  );
}

function ScanPage({ filter, page, summary }) {
  const query = `limit=10&page=${page}${filter ? `&result=${filter}` : ''}`;
  const { data: response, error, retry } = useAsync(() => api(`/scans?${query}`), [query]);

  const filters = [
    ['', t('All ({count})', { count: summary.totalScans })],
    ['anemia', t('Anemia ({count})', { count: summary.anemiaResults })],
    ['non_anemia', t('No signs')],
    ['inconclusive', t('Inconclusive')],
  ];

  let body = <Loading />;
  if (error) body = <ErrorCard error={error} onRetry={retry} />;
  else if (response) {
    const { data, meta } = response;
    body = (
      <>
        {data.scans.length ? (
          data.scans.map((scan) => <ScanRow key={scan.id} scan={scan} />)
        ) : (
          <p className="p-4 text-center text-on-surface-variant">{t('No scans match this filter.')}</p>
        )}
        <div className="flex justify-between items-center mt-4 no-print">
          <span className="text-caption text-on-surface-variant">{t('Page {page} of {pages} · scans: {count}', { page: meta.page, pages: meta.totalPages, count: meta.total })}</span>
          <div className="flex gap-2">
            {meta.page > 1 && <Link className={btnSoft} to={link(filter, meta.page - 1)}>{t('Previous')}</Link>}
            {meta.hasNextPage && <Link className={btnSoft} to={link(filter, meta.page + 1)}>{t('Next')}</Link>}
          </div>
        </div>
      </>
    );
  }

  return (
    <Card>
      <div className="flex flex-wrap gap-2 mb-3 no-print">
        {filters.map(([value, label]) => (
          <Link key={value} to={link(value)} className={cx('px-3 py-1.5 rounded-full text-label-sm', value === filter ? 'bg-primary-container text-on-primary' : 'bg-surface-container text-on-surface-variant')}>
            {label}
          </Link>
        ))}
      </div>
      {body}
    </Card>
  );
}

export default function History() {
  const [search] = useSearchParams();
  const filter = RESULTS[search.get('result')] ? search.get('result') : '';
  const page = Math.max(1, parseInt(search.get('page'), 10) || 1);
  const { data: response, error, retry } = useAsync(() => api('/scans/summary'), []);
  const [exporting, run] = useAction();

  if (error) return <ErrorCard error={error} onRetry={retry} />;
  if (!response) return <Loading />;
  const summary = response.data;
  const latest = summary.latestScan;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('History')} subtitle={t('All your screening results.')}>
        {summary.totalScans > 0 && (
          <button type="button" data-testid="csv" disabled={exporting} onClick={() => run(exportHistoryCsv)} className={btnSoft}>
            <Icon name="download" />
            {t('Export CSV')}
          </button>
        )}
        <Link to="/scan" className={btnPrimary}>
          <Icon name="add_a_photo" />
          {t('New scan')}
        </Link>
      </PageHeader>

      {summary.totalScans === 0 ? (
        <NoScans />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card>
              <span className="text-label-md text-on-surface-variant">{t('Total scans')}</span>
              <div className="text-headline-xl">{summary.totalScans}</div>
            </Card>
            <Card>
              <span className="text-label-md text-on-surface-variant">{t('Anemia results')}</span>
              <div className="text-headline-xl">{summary.anemiaResults}</div>
            </Card>
            <Card>
              <span className="text-label-md text-on-surface-variant">{t('Latest result')}</span>
              <div className="my-2"><ResultPill scan={latest} /></div>
              <span className="text-caption text-on-surface-variant">{dateTimeText(latest.createdAt)}</span>
            </Card>
          </div>
          <Trend />
          <ScanPage filter={filter} page={page} summary={summary} />
        </>
      )}
    </div>
  );
}
