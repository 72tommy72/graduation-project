import { Link } from 'react-router-dom';
import { cx } from '../lib/format.js';
import Icon from './Icon.jsx';
import { t } from '../i18n/index.jsx';

const TABS = [
  ['health', 'monitor_heart', 'Health information'],
  ['password', 'lock', 'Password'],
  ['email', 'mail', 'Email'],
  ['devices', 'devices', 'Devices & security'],
];

export default function SettingsNavLinks({ current }) {
  return (
    <>
      <span className="px-3 py-2 text-label-sm text-on-surface-variant uppercase">{t('Account settings')}</span>
      {TABS.map(([id, glyph, label]) => (
        <Link
          key={id}
          to={`/settings/${id}`}
          className={cx('flex items-center gap-2 px-3 py-2 rounded-[10px] text-label-md', id === current ? 'bg-primary-fixed text-primary-container font-semibold' : 'text-on-surface-variant hover:bg-surface-container-low')}
        >
          <Icon name={glyph} className="text-[20px]" />
          {t(label)}
        </Link>
      ))}
    </>
  );
}
