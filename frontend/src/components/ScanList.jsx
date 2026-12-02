import { Link } from 'react-router-dom';
import { dateText, percent, timeText } from '../lib/format.js';
import Icon from './Icon.jsx';
import { btnPrimary, Card, ResultPill } from './ui.jsx';
import { t } from '../i18n/index.jsx';

export function ScanRow({ scan }) {
  return (
    <Link to={`/history/${scan.id}`} className="flex items-center justify-between gap-3 p-3 rounded-xl hover:bg-surface-container-low">
      <span className="flex flex-col">
        <span className="text-label-md">{dateText(scan.createdAt)}</span>
        <span className="text-caption text-on-surface-variant">{timeText(scan.createdAt)}</span>
      </span>
      <span className="flex flex-wrap items-center justify-end gap-2">
        <ResultPill scan={scan} />
        <span className="text-caption text-on-surface-variant">{scan.confidence === null ? '' : t('Conf: {value}', { value: percent(scan.confidence) })}</span>
        <Icon name="chevron_right" className="text-outline" />
      </span>
    </Link>
  );
}

export function NoScans() {
  return (
    <Card>
      <div className="flex flex-col items-center text-center gap-3 py-6">
        <Icon name="document_scanner" className="text-[40px] text-primary-container" />
        <h3 className="text-headline-sm">{t('No scans yet')}</h3>
        <p className="text-on-surface-variant">{t('Your screening results and trends will appear here.')}</p>
        <Link to="/scan" className={btnPrimary}>{t('Start your first scan')}</Link>
      </div>
    </Card>
  );
}
