import { useLanguage } from '../i18n/index.jsx';
import { cx } from '../lib/format.js';
import Icon from './Icon.jsx';

/** Switches between Arabic and English. The label is the language you would switch to. */
export default function LanguageToggle({ className }) {
  const { language, setLanguage } = useLanguage();
  const next = language === 'ar' ? 'en' : 'ar';

  return (
    <button
      type="button"
      data-testid="langToggle"
      lang={next}
      onClick={() => setLanguage(next)}
      className={cx('no-print inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-[10px] text-label-md text-primary-container hover:bg-surface-container-low whitespace-nowrap', className)}
    >
      {/* The icon is dropped on phones to leave room in the header. */}
      <span className="hidden sm:flex">
        <Icon name="language" className="text-[20px]" />
      </span>
      <span>{next === 'ar' ? 'العربية' : 'English'}</span>
    </button>
  );
}
