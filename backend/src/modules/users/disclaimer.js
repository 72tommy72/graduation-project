import { config } from '../../config/env.js';
import { AppError, ErrorCodes } from '../../common/errors/AppError.js';
import { DEFAULT_LANGUAGE } from './user.constants.js';

/**
 * The medical disclaimer users must accept before their first scan. Bump the version whenever
 * the text changes materially: every user is then asked to accept it again (the API answers
 * CONSENT_REQUIRED on POST /scans until they do).
 */
export const DISCLAIMER_VERSION = '2026-12-01';

const TEXT = {
  en: (app) =>
    `${app} estimates signs of anemia from a photo of the inner lower eyelid using an image-analysis model. ` +
    'It is an educational prototype and screening aid, not a medical diagnosis: it was about 80% accurate on test photos, so its result can be wrong. ' +
    'Do not use it to start, stop or change any treatment. ' +
    'Confirm any result with a blood test (CBC) and a qualified healthcare professional. ' +
    'Your photo is analysed and not stored; your results and health profile are kept in your account until you delete them.',
  ar: (app) =>
    `يقدّر ${app} علامات الأنيميا من صورة للجفن السفلي الداخلي باستخدام نموذج لتحليل الصور. ` +
    'هذا نموذج تعليمي تجريبي وأداة فحص مبدئي وليست تشخيصًا طبيًا: دقته حوالي 80% على صور الاختبار، لذا قد تكون نتيجته خطأ. ' +
    'لا تعتمد عليها لبدء أي علاج أو إيقافه أو تغييره. ' +
    'أكِّد أي نتيجة بتحليل دم (صورة دم كاملة CBC) ومع طبيب مختص. ' +
    'تُحلَّل صورتك ولا يتم حفظها، أما نتائجك وملفك الصحي فيُحفظان في حسابك حتى تحذفهما.',
};

export const getDisclaimer = (language = DEFAULT_LANGUAGE) => {
  const lang = TEXT[language] ? language : DEFAULT_LANGUAGE;
  return { version: DISCLAIMER_VERSION, language: lang, text: TEXT[lang](config.appName) };
};

export const hasCurrentConsent = (user) => user?.consent?.disclaimerVersion === DISCLAIMER_VERSION;

/** Consent is only recorded for the text the user was actually shown. */
export const assertCurrentDisclaimerVersion = (version) => {
  if (version !== DISCLAIMER_VERSION) {
    throw AppError.conflict(
      'The disclaimer has changed. Show the current text (GET /api/v2/users/disclaimer) and ask again.',
      ErrorCodes.DISCLAIMER_OUTDATED,
    );
  }
};
