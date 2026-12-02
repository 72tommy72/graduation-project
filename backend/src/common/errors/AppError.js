/**
 * An expected, client-facing error. Anything that is not an AppError (or one of the
 * library errors mapped in the error handler) is treated as a 500 and its message is hidden
 * from clients in production.
 */
export class AppError extends Error {
  /**
   * @param {string} message  Human-readable message returned to the client.
   * @param {number} statusCode HTTP status code.
   * @param {string} code  Stable machine-readable code clients can branch on.
   * @param {unknown} [details] Optional structured details (e.g. validation errors).
   */
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }

  static badRequest(message, code = 'BAD_REQUEST', details) {
    return new AppError(message, 400, code, details);
  }

  static unauthorized(message = 'Authentication required', code = 'UNAUTHORIZED') {
    return new AppError(message, 401, code);
  }

  static forbidden(message = 'You are not allowed to perform this action', code = 'FORBIDDEN') {
    return new AppError(message, 403, code);
  }

  static notFound(message = 'Resource not found', code = 'NOT_FOUND') {
    return new AppError(message, 404, code);
  }

  static conflict(message, code = 'CONFLICT') {
    return new AppError(message, 409, code);
  }

  static unprocessable(message, code = 'UNPROCESSABLE_ENTITY') {
    return new AppError(message, 422, code);
  }

  static serviceUnavailable(message, code = 'SERVICE_UNAVAILABLE') {
    return new AppError(message, 503, code);
  }
}

/** Error codes shared between the API, the OpenAPI spec and the tests. */
export const ErrorCodes = Object.freeze({
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  ROUTE_NOT_FOUND: 'ROUTE_NOT_FOUND',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  ACCOUNT_NOT_CONFIRMED: 'ACCOUNT_NOT_CONFIRMED',
  TOKEN_MISSING: 'TOKEN_MISSING',
  TOKEN_INVALID: 'TOKEN_INVALID',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
  SESSION_REVOKED: 'SESSION_REVOKED',
  REFRESH_TOKEN_INVALID: 'REFRESH_TOKEN_INVALID',
  REFRESH_TOKEN_REUSED: 'REFRESH_TOKEN_REUSED',
  INVALID_OR_EXPIRED_LINK: 'INVALID_OR_EXPIRED_LINK',
  INVALID_OR_EXPIRED_CODE: 'INVALID_OR_EXPIRED_CODE',
  EMAIL_IN_USE: 'EMAIL_IN_USE',
  WRONG_PASSWORD: 'WRONG_PASSWORD',
  IMAGE_REQUIRED: 'IMAGE_REQUIRED',
  INVALID_IMAGE: 'INVALID_IMAGE',
  FILE_TOO_LARGE: 'FILE_TOO_LARGE',
  NOT_AN_EYE_IMAGE: 'NOT_AN_EYE_IMAGE',
  UPSTREAM_ERROR: 'UPSTREAM_ERROR',
  UPSTREAM_TIMEOUT: 'UPSTREAM_TIMEOUT',
  UPSTREAM_BUSY: 'UPSTREAM_BUSY',
  SERVER_BUSY: 'SERVER_BUSY',
  FEATURE_NOT_CONFIGURED: 'FEATURE_NOT_CONFIGURED',
  RATE_LIMITED: 'RATE_LIMITED',
  CONSENT_REQUIRED: 'CONSENT_REQUIRED',
  DISCLAIMER_OUTDATED: 'DISCLAIMER_OUTDATED',
  GONE: 'GONE',
});
