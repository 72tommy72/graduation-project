/** Mirrors the backend's rules for new passwords. */
export const passwordRules = (value) => ({
  len: value.length >= 8,
  letter: /[A-Za-z]/.test(value),
  number: /\d/.test(value),
});
