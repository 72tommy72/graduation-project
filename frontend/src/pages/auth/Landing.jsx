import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/Icon.jsx';
import { cx } from '../../lib/format.js';
import { t } from '../../i18n/index.jsx';

export default function Landing() {
  const steps = useRef(null);
  const [open, setOpen] = useState([0]); // which questions are expanded
  const toggle = (index) => setOpen((list) => (list.includes(index) ? list.filter((i) => i !== index) : [...list, index]));
  const scrollToSteps = (event) => {
    event.preventDefault();
    steps.current.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="flex flex-col w-full">
      <div className="relative w-full overflow-hidden">
        <div className="absolute -top-32 -start-32 w-96 h-96 rounded-full bg-primary-fixed/30 blur-3xl pointer-events-none" />
        <div className="absolute top-1/3 -end-24 w-80 h-80 rounded-full bg-secondary-fixed/20 blur-3xl pointer-events-none" />
        <section className="max-w-[1200px] mx-auto px-margin lg:px-margin-desktop py-space-xl lg:py-space-2xl">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-xl lg:gap-space-2xl items-center">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-space-lg">
              <div className="inline-flex items-center gap-space-xs self-start px-3 py-1 rounded-full bg-surface-container text-primary-container font-label-sm text-label-sm shadow-sm">
                <Icon name="visibility" className="text-[16px] text-secondary" />
                <span>{t('Non-Invasive AI Screening')}</span>
              </div>
              <div className="space-y-space-sm">
                <h1 className="font-headline-xl text-headline-xl text-on-surface font-semibold tracking-tight leading-tight">
                  {t('Check for signs of anemia in seconds')}
                </h1>
                <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed max-w-[480px]">
                  {t('Take a photo of your inner lower eyelid with your phone or laptop camera. We analyse it and keep your results in one place.')}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-space-md pt-space-xs">
                <Link className="inline-flex items-center justify-center h-[44px] px-6 rounded-[10px] bg-primary-container text-on-primary font-body-lg text-body-lg font-medium shadow-sm hover:bg-primary transition-all duration-200 active:scale-[0.98]" data-path="screening-flow" to="/register">
                  {t('Start a free check')}
                  <Icon name="arrow_forward" className="ms-1.5 text-[18px]" />
                </Link>
                <a className="inline-flex items-center justify-center h-[44px] px-6 rounded-[10px] bg-transparent text-primary-container font-body-lg text-body-lg font-medium hover:bg-primary-fixed/40 transition-colors duration-200" href="#how-it-works" onClick={scrollToSteps}>
                  <Icon name="play_circle" className="me-1.5 text-[18px]" />
                  {' '}
                  {t('How it works')}
                </a>
              </div>
              <div className="flex items-center gap-space-xs text-on-surface-variant pt-space-xs">
                <Icon name="verified_user" className="text-[17px] text-outline" />
                <span className="font-caption text-caption">{t('A screening tool, not a medical diagnosis.')}</span>
              </div>
            </div>
            <div className="lg:col-span-6 relative flex justify-center items-center">
              <div className="absolute inset-0 bg-surface-container-low rounded-3xl -rotate-1 scale-95 transition-transform duration-500 hover:rotate-0" />
              <div className="relative w-full max-w-[540px] bg-surface-container-lowest rounded-3xl shadow-[0_4px_24px_-2px_rgba(99,14,43,0.06),0_2px_8px_-1px_rgba(0,0,0,0.03)] overflow-hidden" />
            </div>
          </div>
        </section>
        <section className="max-w-[1200px] mx-auto px-margin lg:px-margin-desktop py-space-xl lg:py-space-2xl" id="how-it-works" ref={steps}>
          <div className="text-center max-w-xl mx-auto mb-space-xl">
            <span className="font-label-sm text-label-sm uppercase tracking-wider text-secondary font-semibold">{t('Step-by-Step Procedure')}</span>
            <h2 className="font-headline-lg text-headline-lg text-on-surface font-semibold tracking-tight mt-1">{t('How it works')}</h2>
            <p className="font-body-md text-body-md text-on-surface-variant mt-space-xs">{t('Three steps from a photo to a screening estimate.')}</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-space-lg">
            <div className="group bg-surface-container-lowest p-6 rounded-2xl shadow-[0_4px_20px_-2px_rgba(99,14,43,0.04)] hover:shadow-[0_8px_28px_rgba(99,14,43,0.08)] transition-all duration-300 flex flex-col justify-between">
              <div>
                <div className="w-12 h-12 rounded-xl bg-primary-fixed/50 text-primary-container flex items-center justify-center mb-space-md group-hover:scale-105 transition-transform">
                  <Icon name="photo_camera" className="text-[24px]" />
                </div>
                <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold mb-2">{t('1. Take a photo of your inner eyelid')}</h3>
                <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">
                  {t('Find balanced natural lighting. Gently rest a clean finger beneath your eye and roll down your lower lid until the pink palpebral conjunctiva is visible.')}
                </p>
              </div>
              <div className="mt-space-md pt-space-sm flex items-center gap-2 text-secondary font-label-sm text-label-sm">
                <Icon name="wb_sunny" className="text-[16px]" />
                <span>{t('Natural diffuse light is ideal')}</span>
              </div>
            </div>
            <div className="group bg-surface-container-lowest p-6 rounded-2xl shadow-[0_4px_20px_-2px_rgba(99,14,43,0.04)] hover:shadow-[0_8px_28px_rgba(99,14,43,0.08)] transition-all duration-300 flex flex-col justify-between">
              <div>
                <div className="w-12 h-12 rounded-xl bg-primary-fixed/50 text-primary-container flex items-center justify-center mb-space-md group-hover:scale-105 transition-transform">
                  <Icon name="analytics" className="text-[24px]" />
                </div>
                <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold mb-2">{t('2. We analyse it in seconds')}</h3>
                <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">
                  {t('An image-analysis model checks that the photo shows an eyelid, then estimates signs of anemia.')}
                </p>
              </div>
            </div>
            <div className="group bg-surface-container-lowest p-6 rounded-2xl shadow-[0_4px_20px_-2px_rgba(99,14,43,0.04)] hover:shadow-[0_8px_28px_rgba(99,14,43,0.08)] transition-all duration-300 flex flex-col justify-between">
              <div>
                <div className="w-12 h-12 rounded-xl bg-primary-fixed/50 text-primary-container flex items-center justify-center mb-space-md group-hover:scale-105 transition-transform">
                  <Icon name="query_stats" className="text-[24px]" />
                </div>
                <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold mb-2">{t('3. Track your results over time')}</h3>
                <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">
                  {t('Your results are saved to your history so you can see how they change.')}
                </p>
              </div>
            </div>
          </div>
        </section>
        <section className="max-w-[1200px] mx-auto px-margin lg:px-margin-desktop py-space-md">
          <div className="bg-surface-container-lowest rounded-2xl p-space-lg lg:p-space-xl shadow-[0_2px_12px_rgba(99,14,43,0.04)]">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-space-lg items-center">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-primary-fixed/40 text-primary-container flex items-center justify-center shrink-0">
                  <Icon name="cloud_off" className="text-[20px]" style={{ fontVariationSettings: '\'FILL\' 1' }} />
                </div>
                <div>
                  <h4 className="font-headline-sm text-body-lg text-on-surface font-semibold">{t('Your photo is analysed and not stored')}</h4>
                  <p className="font-caption text-caption text-on-surface-variant mt-0.5">{t('Photos are used only for the analysis, then discarded.')}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-primary-fixed/40 text-primary-container flex items-center justify-center shrink-0">
                  <Icon name="lock" className="text-[20px]" style={{ fontVariationSettings: '\'FILL\' 1' }} />
                </div>
                <div>
                  <h4 className="font-headline-sm text-body-lg text-on-surface font-semibold">{t('Your health data stays private')}</h4>
                  <p className="font-caption text-caption text-on-surface-variant mt-0.5">
                    {t('Your results and health profile stay in your account until you delete them.')}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-primary-fixed/40 text-primary-container flex items-center justify-center shrink-0">
                  <Icon name="clinical_notes" className="text-[20px]" style={{ fontVariationSettings: '\'FILL\' 1' }} />
                </div>
                <div>
                  <h4 className="font-headline-sm text-body-lg text-on-surface font-semibold">{t('Results come with clear next steps')}</h4>
                  <p className="font-caption text-caption text-on-surface-variant mt-0.5">{t('See what each result means and when to talk to a doctor.')}</p>
                </div>
              </div>
            </div>
          </div>
        </section>
        <section className="max-w-[1200px] mx-auto px-margin lg:px-margin-desktop py-space-xl lg:py-space-2xl">
          <div className="max-w-2xl mx-auto">
            <div className="text-center mb-space-lg">
              <span className="font-label-sm text-label-sm uppercase tracking-wider text-secondary font-semibold">{t('Answers & Clarity')}</span>
              <h2 className="font-headline-lg text-headline-lg text-on-surface font-semibold tracking-tight mt-1">{t('Frequently Asked Questions')}</h2>
            </div>
            <div className="space-y-space-sm" id="faq-accordion-group">
              <div className="bg-surface-container-lowest rounded-2xl overflow-hidden shadow-sm transition-all duration-200">
                <button aria-expanded={open.includes(0)} className="faq-toggle w-full px-6 py-5 text-start flex items-center justify-between gap-4 focus:outline-none" type="button" onClick={() => toggle(0)}>
                  <span className="font-headline-sm text-body-lg text-on-surface font-semibold">{t('Is this a diagnosis?')}</span>
                  <Icon name={open.includes(0) ? 'expand_less' : 'expand_more'} className="faq-icon text-primary-container transition-transform duration-300 rotate-180" />
                </button>
                <div className={cx('faq-content px-6 pb-5 pt-0 block', !open.includes(0) && 'hidden')}>
                  <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">
                    {t('No. It is a screening aid and its result can be wrong. Confirm any result with a blood test (CBC) and a healthcare professional.')}
                  </p>
                </div>
              </div>
              <div className="bg-surface-container-lowest rounded-2xl overflow-hidden shadow-sm transition-all duration-200">
                <button aria-expanded={open.includes(1)} className="faq-toggle w-full px-6 py-5 text-start flex items-center justify-between gap-4 focus:outline-none" type="button" onClick={() => toggle(1)}>
                  <span className="font-headline-sm text-body-lg text-on-surface font-semibold">{t('How accurate is it?')}</span>
                  <Icon name={open.includes(1) ? 'expand_less' : 'expand_more'} className="faq-icon text-primary-container transition-transform duration-300" />
                </button>
                <div className={cx('faq-content px-6 pb-5 pt-0', !open.includes(1) && 'hidden')}>
                  <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">
                    {t('It gives an estimate from an image-analysis model, with a confidence score. Lighting and focus affect it, and unclear photos are reported as inconclusive.')}
                  </p>
                </div>
              </div>
              <div className="bg-surface-container-lowest rounded-2xl overflow-hidden shadow-sm transition-all duration-200">
                <button aria-expanded={open.includes(2)} className="faq-toggle w-full px-6 py-5 text-start flex items-center justify-between gap-4 focus:outline-none" type="button" onClick={() => toggle(2)}>
                  <span className="font-headline-sm text-body-lg text-on-surface font-semibold">{t('What happens to my photo?')}</span>
                  <Icon name={open.includes(2) ? 'expand_less' : 'expand_more'} className="faq-icon text-primary-container transition-transform duration-300" />
                </button>
                <div className={cx('faq-content px-6 pb-5 pt-0', !open.includes(2) && 'hidden')}>
                  <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">
                    {t('It is sent to the server and the image-analysis service to be analysed. It is not saved in your account.')}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
        <section className="max-w-[1200px] mx-auto px-margin lg:px-margin-desktop pb-space-2xl">
          <div className="rounded-2xl p-5 bg-surface-container-low text-on-surface-variant flex items-center justify-center gap-3 text-center">
            <Icon name="info" className="text-[20px] text-primary shrink-0" />
            <p className="font-caption text-caption max-w-3xl">
              <strong className="font-semibold text-on-surface">{t('Medical Disclaimer:')}</strong>
              {' '}
              {t('Results are estimates from an image-analysis model. Confirm any result with a blood test and a healthcare professional. Do not alter medication, iron supplements, or medical treatment without physician advice.')}
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
