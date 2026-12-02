import sharp from 'sharp';
import { logger } from '../../config/logger.js';
import { AppError, ErrorCodes } from '../../common/errors/AppError.js';

// Decoding is the expensive part: a small, highly compressed (e.g. progressive) JPEG can need
// ~3 bytes per pixel of RAM while it is decoded. 30 MP covers every normal phone photo under
// the 5 MB upload limit (24 MP photos included) and keeps one decode around 100 MB.
export const MAX_INPUT_PIXELS = 30_000_000;
// Photos are decoded one at a time; a few more wait, the rest get 503. Measured with 8
// simultaneous 24 MP progressive JPEGs: peak RSS ~205 MB with 1 at a time vs ~405 MB with 2
// (glibc keeps freed decode buffers), at ~0.25 s per photo — fine for a small instance.
const MAX_CONCURRENT = 1;
const MAX_WAITING = 10;

// libvips' operation cache only helps repeated work on the same image; turn it off so memory
// is returned as soon as a request is done.
sharp.cache(false);

/**
 * Small counting semaphore: runs at most `concurrency` tasks at a time and queues up to
 * `maxQueue` more; beyond that it fails fast with 503 instead of letting memory grow.
 */
export const createGate = ({ concurrency, maxQueue }) => {
  let active = 0;
  const waiting = [];

  const release = () => {
    const next = waiting.shift();
    if (next) {
      // Hand the slot straight to the next waiting task: `active` stays the same.
      next();
    } else {
      active -= 1;
    }
  };

  return {
    async run(task) {
      if (active < concurrency) {
        active += 1;
      } else {
        if (waiting.length >= maxQueue) {
          throw AppError.serviceUnavailable(
            'The server is busy analysing other photos. Please try again in a moment.',
            ErrorCodes.SERVER_BUSY,
          );
        }
        await new Promise((resolve) => waiting.push(resolve));
      }
      try {
        return await task();
      } finally {
        release();
      }
    },
    stats: () => ({ active, waiting: waiting.length }),
  };
};

const gate = createGate({ concurrency: MAX_CONCURRENT, maxQueue: MAX_WAITING });

/**
 * Prepares an uploaded photo for the models:
 *  - applies the EXIF orientation (phones store most photos sideways and only set a flag;
 *    a rotated eyelid is much harder for the detector),
 *  - downsizes it so the longest side is at most `maxSide` (Roboflow downsizes anyway; sending
 *    a 12 MP photo only adds upload time and the risk of a timeout),
 *  - flattens transparency onto white and re-encodes as JPEG,
 *  - drops all metadata (GPS location, device) before the photo leaves the server.
 *
 * The header is read first, so photos above `maxPixels` are refused without being decoded.
 * Files that pass the magic-byte check but cannot be decoded are rejected with 400.
 *
 * @param {Buffer} buffer the uploaded JPEG/PNG bytes
 * @param {{ maxSide: number, maxPixels?: number }} options
 * @returns {Promise<{ buffer: Buffer, width: number, height: number }>}
 */
export const prepareForAnalysis = (buffer, { maxSide, maxPixels = MAX_INPUT_PIXELS }) =>
  gate.run(async () => {
    let meta;
    try {
      meta = await sharp(buffer).metadata();
    } catch (err) {
      logger.warn({ reason: err?.message }, 'Uploaded image could not be read');
      throw AppError.badRequest(
        'The image could not be read. Send a clear JPEG or PNG photo.',
        ErrorCodes.INVALID_IMAGE,
      );
    }
    if (!meta.width || !meta.height || meta.width * meta.height > maxPixels) {
      throw AppError.badRequest(
        `The photo resolution is too high (more than ${Math.floor(maxPixels / 1_000_000)} megapixels). Send a smaller photo.`,
        ErrorCodes.INVALID_IMAGE,
      );
    }

    try {
      const { data, info } = await sharp(buffer, { failOn: 'error', limitInputPixels: maxPixels })
        .rotate()
        .resize({ width: maxSide, height: maxSide, fit: 'inside', withoutEnlargement: true })
        .flatten({ background: '#ffffff' })
        .jpeg({ quality: 90 })
        .toBuffer({ resolveWithObject: true });
      return { buffer: data, width: info.width, height: info.height };
    } catch (err) {
      logger.warn({ reason: err?.message }, 'Uploaded image could not be decoded');
      throw AppError.badRequest(
        'The image could not be read. Send a clear JPEG or PNG photo.',
        ErrorCodes.INVALID_IMAGE,
      );
    }
  });
