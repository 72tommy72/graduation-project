import { config } from '../../config/env.js';

/**
 * How the refresh token travels for /api/v2 (REFRESH_TOKEN_TRANSPORT):
 *  - "cookie": httpOnly cookie only (web apps). JavaScript can never read it, so an XSS bug
 *    cannot steal a 30-day credential; the JSON carries only the access token.
 *  - "body":   JSON only (native mobile apps keep it in secure storage).
 *  - "both":   decided per request, so a browser still never sees it in JSON:
 *              login from a browser (it sends an `Origin` header) → cookie; login from a
 *              native app (no `Origin`) → body; refresh answers on the channel the token came in.
 */
const mode = () => config.web.refreshTransport;
const cookieEnabled = () => mode() !== 'body';
const bodyEnabled = () => mode() !== 'cookie';

const cookieOptions = () => ({
  httpOnly: true,
  secure: config.web.cookie.secure,
  sameSite: config.web.cookie.sameSite,
  path: config.web.cookie.path,
});

const countRefreshCookies = (req) =>
  String(req.headers.cookie ?? '')
    .split(';')
    .filter((part) => part.trim().startsWith(`${config.web.cookie.name}=`)).length;

/**
 * @returns {{ token: string|null, source: 'body'|'cookie'|null, ambiguous?: boolean }}
 * `ambiguous` = more than one refresh cookie arrived (e.g. one planted for a parent domain);
 * such a request is refused rather than guessing which cookie is ours.
 */
export const readRefreshToken = (req) => {
  const fromBody = bodyEnabled() ? req.validated?.body?.refreshToken : undefined;
  if (fromBody) return { token: fromBody, source: 'body' };
  if (!cookieEnabled()) return { token: null, source: null };
  if (countRefreshCookies(req) > 1) return { token: null, source: 'cookie', ambiguous: true };
  const fromCookie = req.cookies?.[config.web.cookie.name];
  return fromCookie ? { token: fromCookie, source: 'cookie' } : { token: null, source: null };
};

const channelFor = (req, source) => {
  if (mode() !== 'both') return mode();
  if (source) return source;
  return req.get('origin') ? 'cookie' : 'body';
};

/**
 * Delivers a freshly issued token pair: sets the cookie or leaves the refresh token in the
 * JSON, and returns the object to put in the response body.
 * @param {'body'|'cookie'|null} [source] where the presented refresh token came from (refresh only)
 */
export const presentTokens = (req, res, tokens, source = null) => {
  if (channelFor(req, source) === 'body') return tokens;
  res.cookie(config.web.cookie.name, tokens.refreshToken, {
    ...cookieOptions(),
    expires: new Date(tokens.refreshTokenExpiresAt),
  });
  const { refreshToken: _hidden, ...withoutRefreshToken } = tokens;
  return withoutRefreshToken;
};

export const clearRefreshCookie = (res) => {
  if (cookieEnabled()) res.clearCookie(config.web.cookie.name, cookieOptions());
};

/** Whether legacy (v1) routes may hand out a refresh token in JSON. */
export const bodyTokensAllowed = bodyEnabled;
