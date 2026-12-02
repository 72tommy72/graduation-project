/**
 * Arabic / English switching, without an extra library.
 *
 * - Write texts in English inside t('…'). The Arabic wording lives in ar.js under the same
 *   English sentence; a missing entry simply shows the English one.
 * - Variables go in braces: t('Page {page} of {total}', { page: 1, total: 3 }).
 *   A variable may also be an element, e.g. { email: <b>…</b> }.
 * - The choice is saved in the browser and sets <html lang dir>, so the layout mirrors itself.
 */
import { createContext, createElement, Fragment, useCallback, useContext, useMemo, useState } from 'react';
import ar from './ar.js';

const STORAGE_KEY = 'anemia-check-lang';
const SUPPORTED = ['en', 'ar'];

function initialLanguage() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (SUPPORTED.includes(saved)) return saved;
  } catch {
    // Storage can be blocked; fall back to the browser's language.
  }
  return navigator.language?.startsWith('ar') ? 'ar' : 'en';
}

function applyToPage(language) {
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
}

let current = initialLanguage();
applyToPage(current);

export const getLanguage = () => current;
export const isArabic = () => current === 'ar';
/** Locale for dates and numbers. Arabic keeps the digits 0-9 to match the rest of the data. */
export const getLocale = () => (current === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB');

export function t(text, params) {
  const template = (current === 'ar' && ar[text]) || text;
  if (!params) return template;
  // Odd positions of the split are the variable names.
  const parts = String(template)
    .split(/\{(\w+)\}/)
    .map((part, i) => (i % 2 ? (params[part] ?? '') : part));
  if (Object.values(params).every((value) => typeof value !== 'object')) return parts.join('');
  return parts.map((part, i) => createElement(Fragment, { key: i }, part));
}

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [language, setState] = useState(current);

  const setLanguage = useCallback((next) => {
    if (!SUPPORTED.includes(next)) return;
    current = next;
    applyToPage(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Not saved: the choice lasts until the page is reloaded.
    }
    setState(next);
  }, []);

  const value = useMemo(() => ({ language, setLanguage }), [language, setLanguage]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

/** Components that call this re-render when the language changes (App calls it for all pages). */
export const useLanguage = () => useContext(LanguageContext);
