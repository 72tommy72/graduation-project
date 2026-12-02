import multer from 'multer';
import { config } from '../../config/env.js';
import { AppError, ErrorCodes } from '../errors/AppError.js';
import { ACCEPTED_UPLOAD_MIME_TYPES, detectImageType } from '../utils/image-signature.js';

/**
 * Single-image upload kept in memory (never written to disk): images are either forwarded to
 * an external service (Roboflow, Cloudinary) or discarded, so disk storage only leaked files.
 *
 * The declared MIME type is only a first filter (many mobile HTTP clients send
 * `application/octet-stream`); the decision is made on the file's real bytes.
 *
 * @param {string|string[]} fieldNames accepted form field name(s); the first one is canonical.
 */
export const singleImageUpload = (fieldNames) => {
  const names = Array.isArray(fieldNames) ? fieldNames : [fieldNames];

  const parse = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: config.uploads.maxBytes, files: 1, fields: 10, parts: 12 },
    fileFilter: (req, file, cb) => {
      if (!ACCEPTED_UPLOAD_MIME_TYPES.includes(file.mimetype)) {
        return cb(AppError.badRequest('Only JPEG and PNG images are allowed', ErrorCodes.INVALID_IMAGE));
      }
      return cb(null, true);
    },
  }).fields(names.map((name) => ({ name, maxCount: 1 })));

  // Errors from the multipart parser itself ("Boundary not found", truncated bodies...) are
  // client errors, not server errors.
  const parseMultipart = (req, res, next) =>
    parse(req, res, (err) => {
      if (err && !(err instanceof multer.MulterError) && !(err instanceof AppError)) {
        return next(AppError.badRequest('Malformed multipart/form-data request', 'INVALID_MULTIPART'));
      }
      return next(err);
    });

  const requireImage = (req, res, next) => {
    const file = names.map((name) => req.files?.[name]?.[0]).find(Boolean);
    if (!file) {
      return next(
        AppError.badRequest(
          `An image file is required in the "${names[0]}" field`,
          ErrorCodes.IMAGE_REQUIRED,
        ),
      );
    }
    const realType = detectImageType(file.buffer);
    if (!realType) {
      return next(AppError.badRequest('The file is not a valid JPEG or PNG image', ErrorCodes.INVALID_IMAGE));
    }
    file.detectedMimeType = realType;
    req.file = file;
    return next();
  };

  return [parseMultipart, requireImage];
};
