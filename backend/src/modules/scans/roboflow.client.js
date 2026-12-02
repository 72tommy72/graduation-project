import { config } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { AppError, ErrorCodes } from '../../common/errors/AppError.js';
import { mockClassifyAnemia, mockDetectConjunctiva, pickScenario } from './roboflow.mock.js';

const sleep = (ms) => (ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve());

const RETRY_DELAY_MS = 400;
// A retry is only attempted when at least this much of the analysis time budget is left.
const MIN_RETRY_BUDGET_MS = 3000;
const RETRYABLE_STATUSES = new Set([500, 502, 503, 504]);

/** Development mock (ROBOFLOW_MOCK=true): same response shape, simulated latency. */
const callMock = async (mockFn, imageBase64, requestedScenario) => {
  await sleep(config.roboflow.mockDelayMs);
  return mockFn(imageBase64, pickScenario(imageBase64, requestedScenario));
};

/** Time budget for one analysis (both models, including a retry): ROBOFLOW_TIMEOUT_MS. */
export const newDeadline = () => Date.now() + config.roboflow.timeoutMs;

/**
 * Plain-language reason for an upstream status, for logs and `npm run model:check`.
 * Never sent to API clients (they get a generic 502/503).
 */
export const describeUpstreamStatus = (status, body = '') => {
  // Corporate networks and sandboxes answer with their own 403/407 before Roboflow is reached.
  if (status === 407 || (status === 403 && /allowlist|proxy|firewall|blocked by/i.test(body))) {
    return 'The request was blocked by a proxy or firewall on this network before it reached Roboflow';
  }
  if (status === 401 || status === 403) {
    return 'Roboflow rejected the API key (check ROBOFLOW_API_KEY: use the private API key of the workspace that owns the model)';
  }
  if (status === 404) {
    return 'Model not found: the project/version does not exist, was deleted, or belongs to a workspace this API key cannot access';
  }
  if (status === 402 || status === 429) {
    return 'Roboflow quota or rate limit reached (check the plan / credits of the workspace)';
  }
  if (status === 413) return 'The image is too large for the Roboflow API';
  if (status >= 500) return 'Roboflow had a server error (usually temporary)';
  return `Roboflow answered HTTP ${status}`;
};

/** Short, safe excerpt of an error body (Roboflow errors are small JSON messages). */
const readErrorBody = async (response) => {
  try {
    return (await response.text()).slice(0, 300);
  } catch {
    return '';
  }
};

const upstreamError = (message, statusCode, code, upstream) => {
  const err = new AppError(message, statusCode, code);
  // Kept out of API responses by the error handler; used by logs and the model check script.
  err.upstream = upstream;
  return err;
};

const isTimeout = (err) => err?.name === 'TimeoutError' || err?.name === 'AbortError';

const timeoutError = (label, timeoutMs) =>
  upstreamError('The analysis service took too long to respond', 504, ErrorCodes.UPSTREAM_TIMEOUT, {
    model: label,
    reason: `No complete answer within ${timeoutMs} ms`,
  });

const requestOnce = async (endpoint, imageBase64, label, timeoutMs) => {
  // Each attempt gets its own timer, limited to what is left of the analysis budget.
  const signal = AbortSignal.timeout(timeoutMs);
  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: imageBase64,
      signal,
    });
  } catch (err) {
    if (isTimeout(err)) return { error: timeoutError(label, timeoutMs), retry: false };
    return {
      error: upstreamError('The analysis service is unreachable', 502, ErrorCodes.UPSTREAM_ERROR, {
        model: label,
        reason: `Network error: ${err?.cause?.code ?? err?.message ?? 'unknown'}`,
      }),
      retry: true,
    };
  }

  if (!response.ok) {
    const body = await readErrorBody(response);
    const upstream = {
      model: label,
      status: response.status,
      reason: describeUpstreamStatus(response.status, body),
      body,
    };
    if (response.status === 429 || response.status === 402) {
      return {
        error: upstreamError(
          'The analysis service is busy. Please try again in a moment.',
          503,
          ErrorCodes.UPSTREAM_BUSY,
          upstream,
        ),
        retry: false,
      };
    }
    return {
      error: upstreamError(
        'The analysis service returned an error',
        502,
        ErrorCodes.UPSTREAM_ERROR,
        upstream,
      ),
      retry: RETRYABLE_STATUSES.has(response.status),
    };
  }

  try {
    return { data: await response.json() };
  } catch (err) {
    // The body can stall after the headers arrived: that is a timeout, not bad JSON.
    if (isTimeout(err)) return { error: timeoutError(label, timeoutMs), retry: false };
    return {
      error: upstreamError(
        'The analysis service returned an invalid response',
        502,
        ErrorCodes.UPSTREAM_ERROR,
        { model: label, status: response.status, reason: 'The response was not JSON' },
      ),
      retry: false,
    };
  }
};

/**
 * Calls a hosted Roboflow model (Serverless API: POST /<project>/<version>, base64 body).
 * Transient failures (network errors, 5xx) are retried once if enough of the analysis budget
 * is left; inference has no side effects. Final failures are logged by the error handler
 * (with the request id and `err.upstream`).
 *
 * @param {number} deadline epoch ms by which the whole analysis must be done
 */
const callModel = async (url, imageBase64, label, deadline) => {
  if (!config.roboflow.apiKey) {
    throw AppError.serviceUnavailable(
      'Image analysis is not configured on this server',
      ErrorCodes.FEATURE_NOT_CONFIGURED,
    );
  }

  // Query-string key: the format accepted by both the Serverless API and the deprecated
  // hosts. It travels inside TLS and the URL is never logged.
  const endpoint = new URL(url);
  endpoint.searchParams.set('api_key', config.roboflow.apiKey);

  const remaining = () => deadline - Date.now();
  if (remaining() <= 0) throw timeoutError(label, 0);

  let attempt = await requestOnce(endpoint, imageBase64, label, remaining());
  if (attempt.error && attempt.retry && remaining() - RETRY_DELAY_MS >= MIN_RETRY_BUDGET_MS) {
    logger.warn({ upstream: attempt.error.upstream }, 'Roboflow request failed; retrying once');
    await sleep(RETRY_DELAY_MS);
    attempt = await requestOnce(endpoint, imageBase64, label, remaining());
  }
  if (attempt.error) throw attempt.error;
  return attempt.data;
};

/** Always the hosted models, even in mock mode (used by `npm run model:check`). */
export const realModels = Object.freeze({
  detectConjunctiva: (imageBase64, { deadline = newDeadline() } = {}) =>
    callModel(config.roboflow.eyeModelUrl, imageBase64, 'conjunctiva-detector', deadline),
  classifyAnemia: (imageBase64, { deadline = newDeadline() } = {}) =>
    callModel(config.roboflow.anemiaModelUrl, imageBase64, 'anemia-classifier', deadline),
});

/**
 * @param {{ mockScenario?: string, deadline?: number }} [options] `mockScenario` is only used
 *   by the development mock; `deadline` shares one time budget across both model calls.
 */
export const detectConjunctiva = (imageBase64, { mockScenario, deadline } = {}) =>
  config.roboflow.mock
    ? callMock(mockDetectConjunctiva, imageBase64, mockScenario)
    : realModels.detectConjunctiva(imageBase64, { deadline });

export const classifyAnemia = (imageBase64, { mockScenario, deadline } = {}) =>
  config.roboflow.mock
    ? callMock(mockClassifyAnemia, imageBase64, mockScenario)
    : realModels.classifyAnemia(imageBase64, { deadline });

/** Model identifiers stored with each scan, e.g. "anemia-detection-kfskz/1" ("mock/..." in mock mode). */
export const modelIds = () =>
  config.roboflow.mock
    ? { eye: 'mock/conjunctiva', anemia: 'mock/anemia' }
    : {
        eye: new URL(config.roboflow.eyeModelUrl).pathname.replace(/^\//, ''),
        anemia: new URL(config.roboflow.anemiaModelUrl).pathname.replace(/^\//, ''),
      };
