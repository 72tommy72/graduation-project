import { SCAN_RESULTS } from './scan.model.js';

const toConfidence = (value) => (typeof value === 'number' && value >= 0 && value <= 1 ? value : null);

/**
 * Highest-confidence conjunctiva detection, or null when nothing was detected.
 * v1 rule: at least one detection means "this is an eye image"; the caller additionally
 * requires a minimum confidence (ROBOFLOW_EYE_MIN_CONFIDENCE).
 */
export const interpretEyeDetection = (response) => {
  const predictions = Array.isArray(response?.predictions) ? response.predictions : [];
  if (predictions.length === 0) return null;
  return Math.max(...predictions.map((p) => toConfidence(p?.confidence) ?? 0));
};

/**
 * Maps the classifier output to a result.
 * v1 rules preserved: both classes → inconclusive; "anemia" → anemic; "non_anemia" → not anemic.
 * Changed on purpose:
 *  - when NO class passes the model threshold, v1 reported "non-anemia" (a false negative in a
 *    health app). It is now "inconclusive";
 *  - a predicted class whose confidence is below `minConfidence` (near a coin flip) is
 *    "inconclusive" too, so borderline photos ask for a retake instead of a firm answer.
 *
 * Supports both Roboflow response formats (multi-label `predicted_classes` and single-label
 * `top`/`predictions[]`).
 *
 * @param {object} response raw classifier response
 * @param {{ minConfidence?: number }} [options]
 */
export const interpretClassification = (response, { minConfidence = 0 } = {}) => {
  const predicted = Array.isArray(response?.predicted_classes)
    ? response.predicted_classes
    : response?.top
      ? [response.top]
      : [];

  const byClass = {};
  if (response?.predictions && !Array.isArray(response.predictions)) {
    for (const [cls, value] of Object.entries(response.predictions)) {
      byClass[cls] = toConfidence(value?.confidence);
    }
  } else if (Array.isArray(response?.predictions)) {
    for (const p of response.predictions) byClass[p?.class] = toConfidence(p?.confidence);
  }

  const hasAnemia = predicted.includes('anemia');
  const hasNonAnemia = predicted.includes('non_anemia');

  let result;
  let isAnemic;
  if (hasAnemia === hasNonAnemia) {
    result = SCAN_RESULTS.INCONCLUSIVE;
    isAnemic = null;
  } else if (hasAnemia) {
    result = SCAN_RESULTS.ANEMIA;
    isAnemic = true;
  } else {
    result = SCAN_RESULTS.NON_ANEMIA;
    isAnemic = false;
  }

  let confidence =
    result === SCAN_RESULTS.INCONCLUSIVE
      ? null
      : (byClass[result] ?? toConfidence(response?.confidence) ?? null);

  // With a minimum set, a missing confidence fails closed too (a health screen should not
  // give a firm answer it cannot back with a number).
  if (minConfidence > 0 && (confidence === null || confidence < minConfidence)) {
    result = SCAN_RESULTS.INCONCLUSIVE;
    isAnemic = null;
    confidence = null;
  }

  return {
    result,
    isAnemic,
    confidence,
    classConfidences: {
      anemia: byClass.anemia ?? null,
      nonAnemia: byClass.non_anemia ?? null,
    },
  };
};

export const RESULT_MESSAGES = Object.freeze({
  [SCAN_RESULTS.ANEMIA]: 'Signs of anemia detected',
  [SCAN_RESULTS.NON_ANEMIA]: 'No signs of anemia detected',
  [SCAN_RESULTS.INCONCLUSIVE]: 'The result is inconclusive. Try again with a clearer photo.',
});

export const MEDICAL_DISCLAIMER =
  'This is an educational prototype and not a medical diagnosis. It is an estimate from an image-analysis model that was about 80% accurate on our test photos, ' +
  'so it can be wrong, especially on ordinary phone photos or different lighting. ' +
  'Confirm any result with a blood test and a qualified healthcare professional.';
