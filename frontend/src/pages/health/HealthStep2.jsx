import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext.jsx';
import Icon from '../../components/Icon.jsx';
import { useToast } from '../../components/Toasts.jsx';
import { useAction } from '../../hooks/useAction.js';
import { useFields } from '../../hooks/useFields.js';
import { useSaveHealth } from '../../hooks/useSaveHealth.js';
import { cx } from '../../lib/format.js';
import { toForm, withoutEmpty } from '../../lib/health.js';
import { t } from '../../i18n/index.jsx';

export default function HealthStep2() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const save = useSaveHealth();
  const [form, bind, setForm] = useFields(toForm(user.healthProfile));
  const choose = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const [busy, run] = useAction();

  const submit = (event) => {
    event.preventDefault();
    run(async () => {
      const { vegetarian, b12, period } = form;
      const body = withoutEmpty({ vegetarian, b12, period, illnesses: form.illnesses.trim() });
      // Medications are optional: an empty box only matters if it clears a saved answer.
      if (form.medications.trim() || user.healthProfile.medications) body.medications = form.medications.trim();
      const saved = Object.keys(body).length ? await save('PATCH', body) : user;
      toast(saved.healthProfileComplete ? t('Health profile saved.') : t('Saved. Some answers are still missing; add them in Settings.'));
      navigate('/dashboard');
    });
  };

  return (
    <div className="w-full max-w-[680px] mx-auto">
      <div className="flex flex-col w-full">
        <div className="w-full bg-surface-container-lowest rounded-xl shadow-[0_4px_24px_-2px_rgba(99,14,43,0.06),0_2px_8px_-1px_rgba(0,0,0,0.03)] p-6 sm:p-9 transition-all duration-300">
          <div className="flex flex-col gap-space-xs mb-space-lg">
            <div className="flex items-center justify-between">
              <span className="font-label-sm text-label-sm text-on-surface-variant uppercase tracking-wider font-semibold">{t('Step 2 of 2')}</span>
              <span className="font-label-sm text-label-sm text-primary-container font-semibold">{t('Calibration')}</span>
            </div>
            <div className="grid grid-cols-2 gap-space-xs w-full mt-1">
              <div className="h-1.5 rounded-full bg-primary-container transition-all" />
              <div className="h-1.5 rounded-full bg-primary-container transition-all" />
            </div>
          </div>
          <div className="mb-space-lg">
            <h1 className="font-headline-lg text-headline-lg text-on-surface tracking-tight">{t('Health details')}</h1>
            <p className="font-body-md text-body-md text-on-surface-variant mt-1.5">
              {t('Dietary habits and clinical background help put your results in context.')}
            </p>
          </div>
          <form className="space-y-space-lg" id="health-profile-form" onSubmit={submit}>
            <div className="flex flex-col gap-space-xs">
              <label className="font-label-md text-label-md text-on-surface font-semibold flex items-center gap-1.5">
                <span>{t('Are you vegetarian?')}</span>
                <Icon name="help" className="text-outline text-[16px] cursor-help" title={t('Nutritional baseline influences non-heme iron uptake estimations.')} />
              </label>
              <div className="grid grid-cols-3 p-1 rounded-lg bg-surface-container h-11 items-center gap-1">
                <button aria-pressed={form.vegetarian === 'Yes'} className="h-full rounded-md font-label-md text-label-md text-on-surface-variant hover:text-on-surface transition-all flex items-center justify-center" data-choice="vegetarian" data-value="Yes" type="button" onClick={() => choose('vegetarian', 'Yes')}>
                  {t('Yes')}
                </button>
                <button aria-pressed={form.vegetarian === 'No'} className="h-full rounded-md font-label-md text-label-md text-on-surface-variant hover:text-on-surface transition-all flex items-center justify-center" data-choice="vegetarian" data-value="No" type="button" onClick={() => choose('vegetarian', 'No')}>
                  {t('No')}
                </button>
                <button aria-pressed={form.vegetarian === 'Sometimes'} className="h-full rounded-md font-label-md text-label-md text-on-surface-variant hover:text-on-surface transition-all flex items-center justify-center" data-choice="vegetarian" data-value="Sometimes" type="button" onClick={() => choose('vegetarian', 'Sometimes')}>
                  {t('Sometimes')}
                </button>
              </div>
            </div>
            <div className="flex flex-col gap-space-xs">
              <div className="flex items-center justify-between">
                <label className="font-label-md text-label-md text-on-surface font-semibold">{t('Vitamin B12 level')}</label>
                <span className="font-caption text-caption text-on-surface-variant">{t('Recent blood test')}</span>
              </div>
              <div aria-label={t('Vitamin B12 level')} className="flex flex-wrap gap-2.5" role="radiogroup">
                <button aria-pressed={form.b12 === 'Normal'} className="px-4 py-2 rounded-lg font-label-md text-label-md transition-all flex items-center gap-2 bg-surface-container-low text-on-surface-variant hover:bg-surface-container" data-choice="b12" data-value="Normal" type="button" onClick={() => choose('b12', 'Normal')}>
                  {t('Normal')}
                </button>
                <button aria-pressed={form.b12 === 'Low'} className="px-4 py-2 rounded-lg font-label-md text-label-md transition-all flex items-center gap-2 bg-surface-container-low text-on-surface-variant hover:bg-surface-container" data-choice="b12" data-value="Low" type="button" onClick={() => choose('b12', 'Low')}>
                  {t('Low')}
                </button>
                <button aria-pressed={form.b12 === "Don't know"} className="px-4 py-2 rounded-lg font-label-md text-label-md transition-all flex items-center gap-2 bg-surface-container-low text-on-surface-variant hover:bg-surface-container" data-choice="b12" data-value="Don't know" type="button" onClick={() => choose('b12', "Don't know")}>
                  {t("Don't know")}
                </button>
              </div>
            </div>
            <div className="flex flex-col gap-space-xs">
              <div className="flex items-center justify-between">
                <label className="font-label-md text-label-md text-on-surface font-semibold" htmlFor="illnesses-field">{t('Current illnesses')}</label>
                <button className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary-fixed text-primary-container font-label-sm text-label-sm font-semibold hover:bg-primary-fixed-dim transition-all" data-testid="illNone" id="btn-illness-none" type="button" onClick={() => choose('illnesses', 'None')}>
                  <Icon name="check_circle" className="text-[16px]" />
                  {' '}
                  {t('None')}
                </button>
              </div>
              <div className="relative">
                <textarea className="w-full rounded-lg bg-surface-container-low text-on-surface placeholder:text-outline p-3.5 font-body-md text-body-md focus:outline-none focus:bg-surface-container-lowest focus:shadow-[0_0_0_2px_#630e2b] transition-all resize-none" id="illnesses-field" maxLength="1000" name="illnesses" placeholder={t('List any known conditions (e.g. celiac disease, kidney disease)...')} rows="3" {...bind('illnesses')} />
              </div>
            </div>
            <div className="flex flex-col gap-space-xs">
              <label className="font-label-md text-label-md text-on-surface font-semibold" htmlFor="meds-field">{t('Medications (optional)')}</label>
              <div className="relative">
                <textarea className="w-full rounded-lg bg-surface-container-low text-on-surface placeholder:text-outline p-3.5 font-body-md text-body-md focus:outline-none focus:bg-surface-container-lowest focus:shadow-[0_0_0_2px_#630e2b] transition-all resize-none" id="meds-field" maxLength="1000" name="medications" placeholder={t('e.g. iron supplements, PPIs, multivitamins')} rows="2" {...bind('medications')} />
              </div>
            </div>
            <div className="flex flex-col gap-space-xs">
              <div className="flex items-center justify-between">
                <label className="font-label-md text-label-md text-on-surface font-semibold">{t('Menstrual period')}</label>
                <span className="font-caption text-caption text-on-surface-variant">{t('Cycle regularity')}</span>
              </div>
              <div aria-label={t('Menstrual cycle status')} className="flex flex-wrap gap-2.5" role="radiogroup">
                <button aria-pressed={form.period === 'Regular'} className="px-4 py-2 rounded-lg font-label-md text-label-md transition-all flex items-center gap-2 bg-surface-container-low text-on-surface-variant hover:bg-surface-container" data-choice="period" data-value="Regular" type="button" onClick={() => choose('period', 'Regular')}>
                  {t('Regular')}
                </button>
                <button aria-pressed={form.period === 'Irregular'} className="px-4 py-2 rounded-lg font-label-md text-label-md transition-all flex items-center gap-2 bg-surface-container-low text-on-surface-variant hover:bg-surface-container" data-choice="period" data-value="Irregular" type="button" onClick={() => choose('period', 'Irregular')}>
                  {t('Irregular')}
                </button>
                <button aria-pressed={form.period === 'Not applicable'} className="px-4 py-2 rounded-lg font-label-md text-label-md transition-all flex items-center gap-2 bg-surface-container-low text-on-surface-variant hover:bg-surface-container" data-choice="period" data-value="Not applicable" type="button" onClick={() => choose('period', 'Not applicable')}>
                  {t('Not applicable')}
                </button>
              </div>
            </div>
            <div className="pt-space-md flex items-center justify-between gap-space-md">
              <Link className="h-11 px-5 rounded-lg font-label-md text-label-md text-primary-container hover:bg-surface-container transition-all flex items-center gap-2 active:scale-95" data-testid="back" to="/onboarding/1">
                <Icon name="arrow_back" className="text-[18px]" />
                {' '}
                {t('Back')}
              </Link>
              <button className={cx('h-11 px-8 rounded-lg bg-primary-container text-on-primary font-label-md text-label-md font-semibold hover:bg-primary transition-all active:scale-95 shadow-[0_4px_16px_rgba(99,14,43,0.2)] flex items-center justify-center gap-2', 'disabled:opacity-60')} id="btn-submit" type="submit" disabled={busy}>
                <span>{t('Save profile')}</span>
                <Icon name="arrow_forward" className="text-[18px]" />
              </button>
            </div>
            <div className="flex items-center justify-center gap-2 text-center pt-space-xs text-on-surface-variant">
              <Icon name="lock" className="text-[16px] text-primary-container" />
              <span className="font-caption text-caption">{t('Your health data is private and only used for your results.')}</span>
            </div>
          </form>
        </div>
        <div className="mt-space-lg w-full bg-surface-container-low rounded-xl p-space-md flex items-start gap-space-md shadow-sm">
          <div className="w-10 h-10 rounded-full bg-primary-fixed flex items-center justify-center shrink-0">
            <Icon name="science" className="text-primary-container text-[20px]" />
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="font-label-md text-label-md text-on-surface font-semibold">{t('Why this matters')}</span>
            <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">
              {t('Diet, B12, illnesses, medications and menstrual cycle can all relate to anemia, and are useful to share with your doctor.')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
