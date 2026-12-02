export const CATEGORY_LABELS = {
  Infants: 'Infant',
  'Young children': 'Young child',
  'Adult males': 'Adult male',
  'Adult female not p': 'Adult female (not pregnant)',
  'Adult female p': 'Adult female (pregnant)',
};

/** Fields needed for a complete profile, with the words used in the "please fill in" message. */
export const REQUIRED_FIELDS = {
  category: 'who the profile is for',
  weight: 'weight',
  height: 'height',
  vegetarian: 'diet',
  b12: 'vitamin B12 level',
  illnesses: 'current illnesses ("None" if none)',
  period: 'menstrual period',
};

/** Form values (strings) from the stored profile. */
export const toForm = (profile) =>
  Object.fromEntries(
    ['category', 'weight', 'height', 'vegetarian', 'b12', 'illnesses', 'medications', 'period'].map((key) => [key, String(profile[key] ?? '')]),
  );

export const numberOrNothing = (text) => (text.trim() === '' ? undefined : Number(text));

/** Drops the answers that were left empty. */
export const withoutEmpty = (object) => Object.fromEntries(Object.entries(object).filter(([, v]) => v !== undefined && v !== ''));
