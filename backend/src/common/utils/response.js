/**
 * Single success envelope for every v1 endpoint:
 * { success: true, message, data, meta? }
 */
export const sendSuccess = (res, { status = 200, message = 'OK', data = null, meta } = {}) => {
  const body = { success: true, message, data };
  if (meta !== undefined) body.meta = meta;
  return res.status(status).json(body);
};

/** Escapes text for safe interpolation into HTML (emails and status pages). */
export const escapeHtml = (value) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
