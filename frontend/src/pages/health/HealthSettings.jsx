import { useAuth } from '../../auth/AuthContext.jsx';
import Icon from '../../components/Icon.jsx';
import SettingsNavLinks from '../../components/SettingsNavLinks.jsx';
import { useToast } from '../../components/Toasts.jsx';
import { useAction } from '../../hooks/useAction.js';
import { useFields } from '../../hooks/useFields.js';
import { useSaveHealth } from '../../hooks/useSaveHealth.js';
import { cx } from '../../lib/format.js';
import { numberOrNothing, REQUIRED_FIELDS, toForm } from '../../lib/health.js';
import { isArabic, t } from '../../i18n/index.jsx';

export default function HealthSettings() {
  const { user } = useAuth();
  const toast = useToast();
  const save = useSaveHealth();
  const [form, bind, setForm] = useFields(toForm(user.healthProfile));
  const choose = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const [busy, run] = useAction();

  const bmiValue = Number(form.weight) / (Number(form.height) / 100) ** 2;
  const bmi = Number.isFinite(bmiValue) && bmiValue > 0 ? t('BMI: {value}', { value: bmiValue.toFixed(1) }) : '';

  const submit = (event) => {
    event.preventDefault();
    run(async () => {
      const body = {
        category: form.category || undefined,
        weight: numberOrNothing(form.weight),
        height: numberOrNothing(form.height),
        vegetarian: form.vegetarian || undefined,
        b12: form.b12 || undefined,
        illnesses: form.illnesses.trim(),
        period: form.period || undefined,
        medications: form.medications.trim(),
      };
      const missing = Object.keys(REQUIRED_FIELDS).filter((key) => body[key] === undefined || body[key] === '');
      if (missing.length) {
        toast(t('Please fill in: {fields}.', { fields: missing.map((key) => t(REQUIRED_FIELDS[key])).join(isArabic() ? '، ' : ', ') }), 'error');
        return;
      }
      await save('PUT', body);
      toast(t('Health information saved.'));
    });
  };

  return (
    <div className="max-w-[1120px] mx-auto px-space-xl py-space-xl">
      <div className="flex flex-col w-full">
        <div className="flex flex-col md:flex-row items-start gap-space-xl w-full">
          <nav aria-label={t('Settings categories')} className="w-full md:w-64 shrink-0 flex flex-col gap-space-xs">
            <SettingsNavLinks current="health" />
          </nav>
          <div className="w-full max-w-[640px] bg-surface-container-lowest rounded-2xl p-space-xl shadow-[0_4px_20px_-2px_rgba(99,14,43,0.05),0_2px_6px_-1px_rgba(0,0,0,0.04)] flex flex-col gap-space-lg">
            <div className="flex flex-col gap-space-xs">
              <div className="flex items-center justify-between">
                <h1 className="font-headline-md text-headline-md text-primary tracking-tight">{t('Health information')}</h1>
              </div>
              <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">{t('Used to interpret your screening results.')}</p>
            </div>
            <form className="flex flex-col gap-space-lg" id="health-form" onSubmit={submit}>
              <div className="flex flex-col gap-space-xs">
                <label className="font-label-sm text-label-sm text-on-surface font-semibold flex items-center justify-between">
                  <span>{t('Who is this profile for?')}</span>
                  <span className="font-caption text-caption text-on-surface-variant font-normal">{t('Sets baseline hemoglobin ranges')}</span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-space-xs pt-space-xs">
                  <button aria-pressed={form.category === 'Infants'} className="group relative flex flex-col p-space-sm rounded-xl bg-surface-container-low text-start hover:bg-surface-container transition-all" data-choice="category" data-value="Infants" type="button" onClick={() => choose('category', 'Infants')}>
                    <span className="font-label-md text-label-md text-on-surface group-hover:text-primary">{t('Infant')}</span>
                    <span className="font-caption text-caption text-on-surface-variant">{t('0–12 months')}</span>
                  </button>
                  <button aria-pressed={form.category === 'Young children'} className="group relative flex flex-col p-space-sm rounded-xl bg-surface-container-low text-start hover:bg-surface-container transition-all" data-choice="category" data-value="Young children" type="button" onClick={() => choose('category', 'Young children')}>
                    <span className="font-label-md text-label-md text-on-surface group-hover:text-primary">{t('Young child')}</span>
                    <span className="font-caption text-caption text-on-surface-variant">{t('1–12 years')}</span>
                  </button>
                  <button aria-pressed={form.category === 'Adult males'} className="group relative flex flex-col p-space-sm rounded-xl bg-surface-container-low text-start hover:bg-surface-container transition-all" data-choice="category" data-value="Adult males" type="button" onClick={() => choose('category', 'Adult males')}>
                    <span className="font-label-md text-label-md text-on-surface group-hover:text-primary">{t('Adult male')}</span>
                    <span className="font-caption text-caption text-on-surface-variant">{t('13+ years')}</span>
                  </button>
                  <button aria-pressed={form.category === 'Adult female not p'} className="group relative flex flex-col p-space-sm rounded-xl bg-surface-container-low text-start hover:bg-surface-container transition-all sm:col-span-2" data-choice="category" data-value="Adult female not p" type="button" onClick={() => choose('category', 'Adult female not p')}>
                    <div className="flex items-center justify-between w-full">
                      <span className="font-label-md text-label-md text-on-surface group-hover:text-primary">{t('Adult female')}</span>
                    </div>
                    <span className="font-caption text-caption text-on-surface-variant">{t('Not pregnant (13+ years)')}</span>
                  </button>
                  <button aria-pressed={form.category === 'Adult female p'} className="group relative flex flex-col p-space-sm rounded-xl bg-surface-container-low text-start hover:bg-surface-container transition-all sm:col-span-1" data-choice="category" data-value="Adult female p" type="button" onClick={() => choose('category', 'Adult female p')}>
                    <span className="font-label-md text-label-md text-on-surface group-hover:text-primary">{t('Adult female')}</span>
                    <span className="font-caption text-caption text-on-surface-variant">{t('Pregnant')}</span>
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-md">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <label className="font-label-sm text-label-sm text-on-surface font-semibold" htmlFor="input-weight">{t('Weight (kg)')}</label>
                  </div>
                  <div className="relative flex items-center">
                    <input className="w-full h-11 px-3.5 bg-surface-container-low rounded-xl font-body-md text-body-md text-on-surface focus:outline-none focus:bg-surface-container-lowest focus:shadow-[0_0_0_2px_#630e2b] transition-all" id="input-weight" max="500" min="0.5" name="weight" step="any" type="number" {...bind('weight')} />
                    <span className="absolute end-3.5 font-label-sm text-label-sm text-on-surface-variant pointer-events-none">{t('kg')}</span>
                  </div>
                  <div className="flex items-center gap-1 text-[#b7791f] pt-0.5">
                    <Icon name="info" className="text-[15px] shrink-0" />
                    <span className="font-caption text-caption leading-tight">{t('Enter a weight between 0.5 and 500 kg')}</span>
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <label className="font-label-sm text-label-sm text-on-surface font-semibold" htmlFor="input-height">{t('Height (cm)')}</label>
                    <span className="font-caption text-caption text-on-surface-variant" data-testid="bmi">{bmi}</span>
                  </div>
                  <div className="relative flex items-center">
                    <input className="w-full h-11 px-3.5 bg-surface-container-low rounded-xl font-body-md text-body-md text-on-surface focus:outline-none focus:bg-surface-container-lowest focus:shadow-[0_0_0_2px_#630e2b] transition-all" id="input-height" max="280" min="20" name="height" step="any" type="number" {...bind('height')} />
                    <span className="absolute end-3.5 font-label-sm text-label-sm text-on-surface-variant pointer-events-none">{t('cm')}</span>
                  </div>
                </div>
              </div>
              <div className="flex flex-col gap-space-xs">
                <label className="font-label-sm text-label-sm text-on-surface font-semibold">{t('Are you vegetarian?')}</label>
                <div className="inline-flex p-1 bg-surface-container-high rounded-xl max-w-sm">
                  <button aria-pressed={form.vegetarian === 'Yes'} className="flex-1 py-1.5 text-center font-label-md text-label-md text-on-surface-variant hover:text-on-surface rounded-lg transition-all" data-choice="vegetarian" data-value="Yes" type="button" onClick={() => choose('vegetarian', 'Yes')}>
                    {t('Yes')}
                  </button>
                  <button aria-pressed={form.vegetarian === 'No'} className="flex-1 py-1.5 text-center font-label-md text-label-md text-on-surface-variant hover:text-on-surface rounded-lg transition-all" data-choice="vegetarian" data-value="No" type="button" onClick={() => choose('vegetarian', 'No')}>
                    {t('No')}
                  </button>
                  <button aria-pressed={form.vegetarian === 'Sometimes'} className="flex-1 py-1.5 text-center font-label-md text-label-md text-on-surface-variant hover:text-on-surface rounded-lg transition-all" data-choice="vegetarian" data-value="Sometimes" type="button" onClick={() => choose('vegetarian', 'Sometimes')}>
                    {t('Sometimes')}
                  </button>
                </div>
              </div>
              <div className="flex flex-col gap-space-xs">
                <label className="font-label-sm text-label-sm text-on-surface font-semibold">{t('Vitamin B12 level')}</label>
                <div className="flex flex-wrap gap-space-xs">
                  <button aria-pressed={form.b12 === 'Normal'} className="h-8 px-3 rounded-full bg-surface-container-low text-on-surface-variant hover:bg-surface-container font-label-sm text-label-sm transition-all flex items-center gap-1.5" data-choice="b12" data-value="Normal" type="button" onClick={() => choose('b12', 'Normal')}>
                    <span>{t('Normal')}</span>
                  </button>
                  <button aria-pressed={form.b12 === 'Low'} className="h-8 px-3 rounded-full bg-surface-container-low text-on-surface-variant hover:bg-surface-container font-label-sm text-label-sm transition-all flex items-center gap-1.5" data-choice="b12" data-value="Low" type="button" onClick={() => choose('b12', 'Low')}>
                    <span>{t('Low')}</span>
                  </button>
                  <button aria-pressed={form.b12 === "Don't know"} className="h-8 px-3 rounded-full bg-surface-container-low text-on-surface-variant hover:bg-surface-container font-label-sm text-label-sm transition-all flex items-center gap-1.5" data-choice="b12" data-value="Don't know" type="button" onClick={() => choose('b12', "Don't know")}>
                    <span>{t("Don't know")}</span>
                  </button>
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-label-sm text-label-sm text-on-surface font-semibold" htmlFor="input-illnesses">{t('Current illnesses')}</label>
                  <button className="font-caption text-caption text-primary hover:underline" data-testid="illReset" type="button" onClick={() => choose('illnesses', 'None')}>
                    {t("Reset to 'None'")}
                  </button>
                </div>
                <textarea className="w-full p-3.5 bg-surface-container-low rounded-xl font-body-md text-body-md text-on-surface focus:outline-none focus:bg-surface-container-lowest focus:shadow-[0_0_0_2px_#630e2b] transition-all resize-none" id="input-illnesses" maxLength="1000" name="illnesses" rows="2" {...bind('illnesses')} />
                <div className="flex items-center gap-space-xs pt-0.5">
                  <button className="px-2.5 py-1 rounded-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-caption text-caption transition-all" data-testid="illNone" type="button" onClick={() => choose('illnesses', 'None')}>
                    {t('Quick fill: None')}
                  </button>
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="font-label-sm text-label-sm text-on-surface font-semibold" htmlFor="input-medications">
                  {t('Medications')}
                  {' '}
                  <span className="font-normal text-on-surface-variant">{t('(optional)')}</span>
                </label>
                <textarea className="w-full p-3.5 bg-surface-container-low rounded-xl font-body-md text-body-md text-on-surface focus:outline-none focus:bg-surface-container-lowest focus:shadow-[0_0_0_2px_#630e2b] transition-all resize-none" id="input-medications" maxLength="1000" name="medications" rows="2" {...bind('medications')} />
              </div>
              <div className="flex flex-col gap-space-xs">
                <label className="font-label-sm text-label-sm text-on-surface font-semibold">{t('Menstrual period')}</label>
                <div className="flex flex-wrap gap-space-xs">
                  <button aria-pressed={form.period === 'Regular'} className="h-8 px-3 rounded-full bg-surface-container-low text-on-surface-variant hover:bg-surface-container font-label-sm text-label-sm transition-all flex items-center gap-1.5" data-choice="period" data-value="Regular" type="button" onClick={() => choose('period', 'Regular')}>
                    <span>{t('Regular')}</span>
                  </button>
                  <button aria-pressed={form.period === 'Irregular'} className="h-8 px-3 rounded-full bg-surface-container-low text-on-surface-variant hover:bg-surface-container font-label-sm text-label-sm transition-all flex items-center gap-1.5" data-choice="period" data-value="Irregular" type="button" onClick={() => choose('period', 'Irregular')}>
                    <span>{t('Irregular')}</span>
                  </button>
                  <button aria-pressed={form.period === 'Not applicable'} className="h-8 px-3 rounded-full bg-surface-container-low text-on-surface-variant hover:bg-surface-container font-label-sm text-label-sm transition-all flex items-center gap-1.5" data-choice="period" data-value="Not applicable" type="button" onClick={() => choose('period', 'Not applicable')}>
                    <span>{t('Not applicable')}</span>
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-end gap-space-md pt-space-md mt-space-xs border-t-0">
                <button className="px-space-md py-2 text-on-surface-variant hover:text-on-surface font-label-md text-label-md transition-colors" data-testid="cancel" type="button" onClick={() => setForm(toForm(user.healthProfile))}>
                  {t('Cancel')}
                </button>
                <button className={cx('h-11 px-5 rounded-[10px] bg-primary-container text-on-primary hover:bg-primary font-label-md text-label-md font-semibold transition-all active:scale-[0.98] shadow-sm flex items-center gap-2', 'disabled:opacity-60')} id="save-btn" type="submit" disabled={busy}>
                  <span>{t('Save changes')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
