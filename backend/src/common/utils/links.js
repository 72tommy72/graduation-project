import { config } from '../../config/env.js';

const FRONTEND_PATHS = {
  confirmEmail: '/confirm-email',
  confirmEmailChange: '/confirm-email-change',
};

const API_PATHS = {
  confirmEmail: '/api/v2/auth/confirm-email',
  confirmEmailChange: '/api/v2/auth/confirm-email-change',
};

/**
 * Link placed in emails.
 *  - With FRONTEND_URL: a page of the web app (`/confirm-email#token=...`), which POSTs the
 *    token to the API and shows the result in the app's own design. The token is in the URL
 *    fragment, which browsers never send to servers, so it cannot end up in access logs,
 *    analytics or Referer headers (the page should remove it with history.replaceState).
 *  - Without it: the API's own GET endpoint, which renders a small HTML page.
 */
export const emailLink = (kind, token) => {
  if (config.web.frontendUrl) {
    return `${config.web.frontendUrl}${FRONTEND_PATHS[kind]}#token=${encodeURIComponent(token)}`;
  }
  return `${config.publicBaseUrl}${API_PATHS[kind]}/${token}`;
};
