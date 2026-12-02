/**
 * Marks responses from the v1-compatibility (legacy) routes as deprecated
 * (RFC 9745 `Deprecation` header + a link to the migration docs).
 */
export const deprecated = (successorPath) => (req, res, next) => {
  res.setHeader('Deprecation', 'true');
  const links = ['</docs>; rel="deprecation"'];
  if (successorPath) links.push(`<${successorPath}>; rel="successor-version"`);
  res.setHeader('Link', links.join(', '));
  next();
};
