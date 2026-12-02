import mongoose from 'mongoose';
import multer from 'multer';
import { AppError, ErrorCodes } from '../errors/AppError.js';
import { config } from '../../config/env.js';

const MULTER_MESSAGES = {
  LIMIT_FILE_SIZE: [413, ErrorCodes.FILE_TOO_LARGE, 'The uploaded file is too large'],
  LIMIT_UNEXPECTED_FILE: [400, 'UNEXPECTED_FILE_FIELD', 'Unexpected file field'],
  LIMIT_FILE_COUNT: [400, 'TOO_MANY_FILES', 'Only one file can be uploaded'],
  LIMIT_PART_COUNT: [400, 'TOO_MANY_PARTS', 'Too many form fields'],
  LIMIT_FIELD_COUNT: [400, 'TOO_MANY_FIELDS', 'Too many form fields'],
  LIMIT_FIELD_KEY: [400, 'FIELD_NAME_TOO_LONG', 'Form field name is too long'],
  LIMIT_FIELD_VALUE: [400, 'FIELD_VALUE_TOO_LONG', 'Form field value is too long'],
};

/**
 * Converts any thrown value into an AppError. Only AppErrors and well-known library errors
 * keep their message; everything else becomes a generic 500.
 */
export const normalizeError = (err) => {
  if (err instanceof AppError) return err;

  if (err instanceof multer.MulterError) {
    const [status, code, message] = MULTER_MESSAGES[err.code] ?? [400, 'UPLOAD_ERROR', err.message];
    const suffix = err.code === 'LIMIT_UNEXPECTED_FILE' && err.field ? `: "${err.field}"` : '';
    return new AppError(`${message}${suffix}`, status, code);
  }

  if (err instanceof mongoose.Error.CastError) {
    return new AppError(`Invalid value for "${err.path}"`, 400, 'INVALID_ID');
  }

  if (err instanceof mongoose.Error.ValidationError) {
    // Mongoose messages embed the stored value ("Path `height` (1.75) is less than…");
    // only the field and the rule are returned.
    const details = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: `${e.path} is invalid (${e.kind})`,
    }));
    return new AppError('Validation failed', 400, ErrorCodes.VALIDATION_ERROR, details);
  }

  if (err?.code === 11000) {
    const field = Object.keys(err.keyPattern ?? err.keyValue ?? {})[0];
    const isEmail = field === 'email' || (!field && /email/.test(String(err.message)));
    if (isEmail) return AppError.conflict('Email is already in use', ErrorCodes.EMAIL_IN_USE);
    return AppError.conflict('Duplicate value', 'DUPLICATE_KEY');
  }

  if (err?.name === 'TokenExpiredError') {
    return AppError.unauthorized('Access token has expired', ErrorCodes.TOKEN_EXPIRED);
  }
  if (err?.name === 'JsonWebTokenError' || err?.name === 'NotBeforeError') {
    return AppError.unauthorized('Invalid access token', ErrorCodes.TOKEN_INVALID);
  }

  // body-parser / http-errors
  if (err?.type === 'entity.parse.failed') {
    return AppError.badRequest('Request body is not valid JSON', 'INVALID_JSON');
  }
  if (err?.type === 'entity.too.large') {
    return new AppError('Request body is too large', 413, 'PAYLOAD_TOO_LARGE');
  }
  const status = err?.statusCode ?? err?.status;
  if (Number.isInteger(status) && status >= 400 && status < 500 && err?.expose) {
    return new AppError(err.message, status, 'BAD_REQUEST');
  }

  const internal = new AppError(
    config.isProduction ? 'Something went wrong. Please try again later.' : String(err?.message ?? err),
    500,
    'INTERNAL_ERROR',
  );
  internal.cause = err;
  return internal;
};

// eslint-disable-next-line no-unused-vars -- Express identifies error middleware by arity.
export const errorHandler = (err, req, res, next) => {
  const appError = normalizeError(err);

  if (appError.statusCode >= 500) {
    req.log?.error({ err: appError.cause ?? err }, 'Unhandled error');
  }

  if (res.headersSent) return;

  const body = {
    success: false,
    message: appError.message,
    error: { code: appError.code },
    requestId: req.id,
  };
  if (appError.details !== undefined) body.error.details = appError.details;
  if (config.isDevelopment && appError.statusCode >= 500) {
    body.error.stack = (appError.cause ?? err)?.stack;
  }

  res.status(appError.statusCode).json(body);
};

export const notFoundHandler = (req, res, next) => {
  next(AppError.notFound(`Route not found: ${req.method} ${req.path}`, ErrorCodes.ROUTE_NOT_FOUND));
};
