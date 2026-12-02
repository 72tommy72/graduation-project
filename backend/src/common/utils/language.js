import { DEFAULT_LANGUAGE, LANGUAGES } from '../../modules/users/user.constants.js';

/**
 * Preferred language from the Accept-Language header (for requests with no signed-in user).
 * Without the header the default is used — `req.acceptsLanguages` alone would return the
 * first candidate in that case.
 */
export const languageFromRequest = (req) => {
  if (!req.get('accept-language')) return DEFAULT_LANGUAGE;
  const match = req.acceptsLanguages(...LANGUAGES);
  return LANGUAGES.includes(match) ? match : DEFAULT_LANGUAGE;
};
