import { getLanguage } from '../i18n/index.jsx';

// One place for every call to the backend (/api/v2).
const BASE = '/api/v2';
let accessToken = null; // memory only, never localStorage
let refreshing = null; // single in-flight refresh shared by all callers
let onSessionEnd = () => {};
let onUser = () => {};

export const configureApi = (handlers) => {
  onSessionEnd = handlers.onSessionEnd;
  onUser = handlers.onUser;
};

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const SESSION_OVER = ['REFRESH_TOKEN_INVALID', 'REFRESH_TOKEN_REUSED', 'SESSION_REVOKED', 'TOKEN_INVALID'];

async function send(path, { method = 'GET', body, headers = {}, signal } = {}) {
  // The server uses Accept-Language for emails sent before sign-in.
  const init = { method, signal, credentials: 'include', headers: { 'Accept-Language': getLanguage(), ...headers } };
  if (accessToken) init.headers.Authorization = `Bearer ${accessToken}`;
  if (body instanceof FormData) init.body = body;
  else if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(BASE + path, init);
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError(0, 'NETWORK_ERROR', 'Network error');
  }
  const json = await res.json().catch(() => null);
  // A server error without a JSON body comes from the proxy: the backend is not running.
  if (!json && res.status >= 500) throw new ApiError(res.status, 'API_UNREACHABLE', 'API is not reachable');
  if (!res.ok || !json?.success) {
    throw new ApiError(res.status, json?.error?.code ?? 'UNKNOWN', json?.message ?? res.statusText, json?.error?.details);
  }
  return json;
}

export function refreshSession() {
  refreshing ??= send('/auth/refresh', { method: 'POST' })
    .then(({ data }) => {
      accessToken = data.tokens.accessToken;
      onUser(data.user);
      return data.user;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

/** Authenticated request: refreshes an expired access token once, then retries. */
export async function api(path, options) {
  try {
    try {
      return await send(path, options);
    } catch (err) {
      if (err.status !== 401 || !['TOKEN_EXPIRED', 'TOKEN_MISSING'].includes(err.code)) throw err;
      await refreshSession();
      return await send(path, options);
    }
  } catch (err) {
    if (SESSION_OVER.includes(err.code)) {
      accessToken = null;
      onSessionEnd();
    }
    throw err;
  }
}

export async function login(email, password) {
  const { data } = await send('/auth/login', { method: 'POST', body: { email, password } });
  accessToken = data.tokens.accessToken;
  onUser(data.user);
  return data.user;
}

export async function logout() {
  await send('/auth/logout', { method: 'POST', body: {} });
  accessToken = null;
}

export const forgetToken = () => {
  accessToken = null;
};
