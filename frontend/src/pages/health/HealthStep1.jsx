import { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext.jsx';
import Icon from '../../components/Icon.jsx';
import { useAction } from '../../hooks/useAction.js';
import { useFields } from '../../hooks/useFields.js';
import { useSaveHealth } from '../../hooks/useSaveHealth.js';
import { cx } from '../../lib/format.js';
import { numberOrNothing, toForm, withoutEmpty } from '../../lib/health.js';
import { t } from '../../i18n/index.jsx';

export default function HealthStep1() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const save = useSaveHealth();
  const [form, bind, setForm] = useFields(toForm(user.healthProfile));
  const choose = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const weightInput = useRef(null);
  const heightInput = useRef(null);
  const [busy, run] = useAction();

  const next = () =>
    run(async () => {
      if (!weightInput.current.reportValidity() || !heightInput.current.reportValidity()) return;
      const body = withoutEmpty({ category: form.category, weight: numberOrNothing(form.weight), height: numberOrNothing(form.height) });
      if (Object.keys(body).length) await save('PATCH', body);
      navigate('/onboarding/2');
    });

  return (
    <div className="w-full max-w-[680px] mx-auto">
      <div className="flex flex-col w-full">
        <div className="bg-surface-container-lowest rounded-xl shadow-xl p-6 sm:p-space-2xl transition-all duration-300">
          <div className="flex flex-col gap-space-sm mb-space-xl">
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm text-secondary uppercase tracking-wider font-semibold">{t('Step 1 of 2')}</span>
              <span className="font-caption text-caption text-on-surface-variant">{t('Profile Baselines')}</span>
            </div>
            <div className="grid grid-cols-2 gap-space-xs w-full h-1.5 rounded-full overflow-hidden bg-surface-container-high">
              <div className="h-full bg-primary-container rounded-full" />
              <div className="h-full bg-surface-container-high rounded-full" />
            </div>
          </div>
          <div className="mb-space-xl">
            <h2 className="font-headline-lg text-headline-lg text-on-surface tracking-tight mb-space-xs">{t('Tell us about you')}</h2>
            <p className="font-body-md text-body-md text-on-surface-variant">{t('This helps interpret your results for your age group.')}</p>
          </div>
          <div className="flex flex-col gap-space-lg">
            <div>
              <div className="flex items-center justify-between mb-space-sm">
                <label className="font-label-md text-label-md text-on-surface font-medium">{t('Who is this profile for?')}</label>
                <span className="font-caption text-caption text-on-surface-variant">{t('Select demographic category')}</span>
              </div>
              <div aria-label={t('Demographic group')} className="grid grid-cols-2 sm:grid-cols-5 gap-space-sm" id="demographic-selector" role="radiogroup">
                <button aria-pressed={form.category === 'Infants'} className="group relative flex flex-col items-center justify-center p-space-sm rounded-lg bg-surface-container-low hover:bg-surface-container transition-all duration-200 text-center min-h-[110px] focus:outline-none" data-choice="category" data-value="Infants" type="button" onClick={() => choose('category', 'Infants')}>
                  <div className="w-10 h-10 rounded-full bg-surface-container-lowest flex items-center justify-center text-on-surface-variant mb-space-xs group-hover:text-primary transition-colors">
                    <Icon name="child_care" className="text-[22px]" />
                  </div>
                  <span className="font-label-sm text-label-sm text-on-surface font-medium leading-tight">{t('Infant')}</span>
                  <span className="font-caption text-caption text-on-surface-variant text-[11px]">{t('0–12m')}</span>
                </button>
                <button aria-pressed={form.category === 'Young children'} className="group relative flex flex-col items-center justify-center p-space-sm rounded-lg bg-surface-container-low hover:bg-surface-container transition-all duration-200 text-center min-h-[110px] focus:outline-none" data-choice="category" data-value="Young children" type="button" onClick={() => choose('category', 'Young children')}>
                  <div className="w-10 h-10 rounded-full bg-surface-container-lowest flex items-center justify-center text-on-surface-variant mb-space-xs group-hover:text-primary transition-colors">
                    <Icon name="escalator_warning" className="text-[22px]" />
                  </div>
                  <span className="font-label-sm text-label-sm text-on-surface font-medium leading-tight">{t('Young child')}</span>
                  <span className="font-caption text-caption text-on-surface-variant text-[11px]">{t('1–12y')}</span>
                </button>
                <button aria-pressed={form.category === 'Adult males'} className="group relative flex flex-col items-center justify-center p-space-sm rounded-lg bg-surface-container-low hover:bg-surface-container transition-all duration-200 text-center min-h-[110px] focus:outline-none" data-choice="category" data-value="Adult males" type="button" onClick={() => choose('category', 'Adult males')}>
                  <div className="w-10 h-10 rounded-full bg-surface-container-lowest flex items-center justify-center text-on-surface-variant mb-space-xs group-hover:text-primary transition-colors">
                    <Icon name="man" className="text-[22px]" />
                  </div>
                  <span className="font-label-sm text-label-sm text-on-surface font-medium leading-tight">{t('Adult male')}</span>
                  <span className="font-caption text-caption text-on-surface-variant text-[11px]">{t('13y+')}</span>
                </button>
                <button aria-pressed={form.category === 'Adult female not p'} className="group relative flex flex-col items-center justify-center p-space-sm rounded-lg bg-surface-container-low hover:bg-surface-container transition-all duration-200 text-center min-h-[110px] focus:outline-none" data-choice="category" data-value="Adult female not p" type="button" onClick={() => choose('category', 'Adult female not p')}>
                  <div className="w-10 h-10 rounded-full bg-surface-container-lowest flex items-center justify-center text-on-surface-variant mb-space-xs group-hover:text-primary transition-colors">
                    <Icon name="woman" className="text-[22px]" style={{ fontVariationSettings: '\'FILL\' 1' }} />
                  </div>
                  <span className="font-label-sm text-label-sm text-on-surface font-medium leading-tight">{t('Adult female')}</span>
                  <span className="font-caption text-caption text-on-surface-variant text-[11px]">{t('Non-pregnant')}</span>
                </button>
                <button aria-pressed={form.category === 'Adult female p'} className="group relative flex flex-col items-center justify-center p-space-sm rounded-lg bg-surface-container-low hover:bg-surface-container transition-all duration-200 text-center min-h-[110px] focus:outline-none col-span-2 sm:col-span-1" data-choice="category" data-value="Adult female p" type="button" onClick={() => choose('category', 'Adult female p')}>
                  <div className="w-10 h-10 rounded-full bg-surface-container-lowest flex items-center justify-center text-on-surface-variant mb-space-xs group-hover:text-primary transition-colors">
                    <Icon name="pregnant_woman" className="text-[22px]" />
                  </div>
                  <span className="font-label-sm text-label-sm text-on-surface font-medium leading-tight">{t('Adult female')}</span>
                  <span className="font-caption text-caption text-on-surface-variant text-[11px]">{t('Pregnant')}</span>
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-md pt-space-xs">
              <div className="flex flex-col gap-space-xs">
                <label className="font-label-sm text-label-sm text-on-surface font-medium" htmlFor="weight-input">{t('Weight')}</label>
                <div className="relative flex items-center">
                  <input className="w-full h-11 pl-space-md pe-14 rounded-lg bg-surface-container-lowest text-on-surface font-body-md text-body-md shadow-sm transition-all focus:outline-none focus:bg-surface-container-lowest placeholder-on-surface-variant/40" id="weight-input" max="500" min="0.5" step="any" type="number" ref={weightInput} {...bind('weight')} />
                  <div className="absolute end-2 px-space-sm py-0.5 rounded bg-surface-container-high text-on-surface-variant font-label-sm text-label-sm uppercase tracking-wider font-semibold pointer-events-none">
                    {t('kg')}
                  </div>
                </div>
              </div>
              <div className="flex flex-col gap-space-xs">
                <label className="font-label-sm text-label-sm text-on-surface font-medium" htmlFor="height-input">{t('Height')}</label>
                <div className="relative flex items-center">
                  <input className="w-full h-11 pl-space-md pe-14 rounded-lg bg-surface-container-lowest text-on-surface font-body-md text-body-md shadow-sm transition-all focus:outline-none focus:bg-surface-container-lowest placeholder-on-surface-variant/40" id="height-input" max="280" min="20" step="any" type="number" ref={heightInput} {...bind('height')} />
                  <div className="absolute end-2 px-space-sm py-0.5 rounded bg-surface-container-high text-on-surface-variant font-label-sm text-label-sm uppercase tracking-wider font-semibold pointer-events-none">
                    {t('cm')}
                  </div>
                </div>
              </div>
            </div>
            <div className="flex items-start gap-space-sm p-space-md rounded-lg bg-surface-container-low">
              <Icon name="info" className="text-secondary text-[20px] mt-0.5" />
              <div className="flex flex-col">
                <span className="font-label-sm text-label-sm text-on-surface font-medium">{t('Why we request this data')}</span>
                <span className="font-caption text-caption text-on-surface-variant leading-relaxed">{t('Used to interpret your screening results.')}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between pt-space-lg mt-space-xl bg-surface-container-lowest">
            <button className="font-label-md text-label-md text-on-surface-variant hover:text-on-surface px-space-sm py-space-xs rounded-lg transition-colors font-medium" data-testid="skip" type="button" onClick={() => navigate('/dashboard')}>
              {t('Skip for now')}
            </button>
            <button className={cx('h-11 px-space-xl rounded-lg bg-primary-container text-on-primary font-label-md text-label-md font-semibold hover:opacity-95 active:scale-98 shadow-sm transition-all flex items-center gap-space-xs', 'disabled:opacity-60')} data-testid="continue" type="button" onClick={next} disabled={busy}>
              <span>{t('Continue')}</span>
              <Icon name="arrow_forward" className="text-[18px]" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
