import Joi from 'joi';
import { Types } from 'mongoose';
import { AppError, ErrorCodes } from '../errors/AppError.js';

const SOURCES = ['params', 'query', 'body'];

/**
 * Validates each request part against its own Joi schema and stores the converted values in
 * `req.validated`. Unknown keys are rejected, which also closes mass-assignment holes because
 * controllers only ever read `req.validated`.
 *
 * Usage: validate({ body: Joi.object({...}), params: Joi.object({...}) })
 */
export const validate = (schemas) => {
  const compiled = Object.fromEntries(
    Object.entries(schemas).map(([source, schema]) => [
      source,
      Joi.isSchema(schema) ? schema : Joi.object(schema),
    ]),
  );

  return (req, res, next) => {
    const validated = { ...req.validated };
    const details = [];

    for (const source of SOURCES) {
      const schema = compiled[source];
      if (!schema) continue;
      const input = source === 'body' ? (req.body ?? {}) : { ...req[source] };
      const { value, error } = schema.validate(input, { abortEarly: false, convert: true });
      if (error) {
        for (const d of error.details) {
          details.push({ field: [source, ...d.path].join('.'), message: d.message.replaceAll('"', '') });
        }
      } else {
        validated[source] = value;
      }
    }

    if (details.length) {
      return next(new AppError('Validation failed', 400, ErrorCodes.VALIDATION_ERROR, details));
    }
    req.validated = validated;
    return next();
  };
};

/** Joi extension for Mongo ObjectIds. */
export const objectId = () =>
  Joi.string().custom((value, helpers) =>
    Types.ObjectId.isValid(value) && String(new Types.ObjectId(value)) === value
      ? value
      : helpers.message('must be a valid id'),
  );
