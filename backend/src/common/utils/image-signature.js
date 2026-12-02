/**
 * Detects the real image type from the file's first bytes ("magic numbers").
 * The client-supplied MIME type is only a hint and can be anything, so uploads are accepted
 * only when the bytes themselves are a JPEG or PNG.
 */
const SIGNATURES = [
  { mime: 'image/jpeg', bytes: [0xff, 0xd8, 0xff] },
  { mime: 'image/png', bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
];

export const detectImageType = (buffer) => {
  if (!Buffer.isBuffer(buffer)) return null;
  const match = SIGNATURES.find(
    ({ bytes }) => buffer.length >= bytes.length && bytes.every((byte, i) => buffer[i] === byte),
  );
  return match ? match.mime : null;
};

/** Declared types accepted before the byte check (octet-stream: default of many mobile clients). */
export const ACCEPTED_UPLOAD_MIME_TYPES = Object.freeze([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'application/octet-stream',
]);
