import { v2 as cloudinary } from 'cloudinary';
import { config } from '../../config/env.js';
import { AppError, ErrorCodes } from '../errors/AppError.js';

let configured = false;

const ensureConfigured = () => {
  if (!config.cloudinary.enabled) {
    throw AppError.serviceUnavailable(
      'Image storage is not configured on this server',
      ErrorCodes.FEATURE_NOT_CONFIGURED,
    );
  }
  if (!configured) {
    cloudinary.config({
      cloud_name: config.cloudinary.cloudName,
      api_key: config.cloudinary.apiKey,
      api_secret: config.cloudinary.apiSecret,
      secure: true,
    });
    configured = true;
  }
};

/**
 * Uploads (or replaces) a user's avatar. The public id is unique per user — v1 reused the
 * shared default image id for everybody, so every upload overwrote the same asset.
 * Images are resized server-side to 512x512 so clients never download multi-MB photos.
 */
export const uploadAvatar = (buffer, userId) => {
  ensureConfigured();
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: `${config.cloudinary.folder}/avatars`,
        public_id: String(userId),
        overwrite: true,
        invalidate: true,
        resource_type: 'image',
        transformation: [{ width: 512, height: 512, crop: 'fill', gravity: 'auto' }],
      },
      (error, result) => {
        if (error || !result) {
          return reject(new AppError('Could not store the image', 502, ErrorCodes.UPSTREAM_ERROR));
        }
        return resolve({ url: result.secure_url, id: result.public_id });
      },
    );
    stream.end(buffer);
  });
};

export const deleteAsset = async (publicId) => {
  if (!publicId) return;
  ensureConfigured();
  await cloudinary.uploader.destroy(publicId, { invalidate: true });
};
