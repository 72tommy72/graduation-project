import crypto from 'node:crypto';

/**
 * Development-only stand-in for the Roboflow models (ROBOFLOW_MOCK=true). It returns
 * responses in exactly the shape the real models use, so the whole pipeline (interpretation,
 * storage, history) runs unchanged — without an API key and without paying per call.
 *
 * - The same photo always gets the same result (derived from a hash of the image).
 * - The `X-Mock-Result` request header forces a scenario, which is handy when building the
 *   result screens: non_anemia | anemia | inconclusive | not_eye.
 */
export const MOCK_SCENARIOS = Object.freeze(['non_anemia', 'anemia', 'inconclusive', 'not_eye']);

const digest = (imageBase64) => crypto.createHash('sha256').update(imageBase64).digest();

/** Roughly 60% non-anemia, 20% anemia, 10% inconclusive, 10% not an eye. */
export const pickScenario = (imageBase64, requested) => {
  if (MOCK_SCENARIOS.includes(requested)) return requested;
  const bucket = digest(imageBase64)[0] % 10;
  if (bucket <= 5) return 'non_anemia';
  if (bucket <= 7) return 'anemia';
  if (bucket === 8) return 'inconclusive';
  return 'not_eye';
};

/** Deterministic confidence in [min, max] for a given image. */
const confidence = (imageBase64, min, max, byteIndex = 1) => {
  const byte = digest(imageBase64)[byteIndex];
  return Math.round((min + (byte / 255) * (max - min)) * 1000) / 1000;
};

export const mockDetectConjunctiva = (imageBase64, scenario) => {
  if (scenario === 'not_eye') return { predictions: [], image: { width: 640, height: 480 } };
  return {
    predictions: [
      {
        x: 320,
        y: 250,
        width: 300,
        height: 110,
        class: 'conjunctiva',
        confidence: confidence(imageBase64, 0.82, 0.97, 2),
      },
    ],
    image: { width: 640, height: 480 },
  };
};

export const mockClassifyAnemia = (imageBase64, scenario) => {
  let anemia;
  let predicted;
  if (scenario === 'anemia') {
    anemia = confidence(imageBase64, 0.7, 0.96);
    predicted = ['anemia'];
  } else if (scenario === 'inconclusive') {
    anemia = 0.5;
    predicted = [];
  } else {
    anemia = Math.round((1 - confidence(imageBase64, 0.7, 0.96)) * 1000) / 1000;
    predicted = ['non_anemia'];
  }
  return {
    predictions: {
      anemia: { confidence: anemia },
      non_anemia: { confidence: Math.round((1 - anemia) * 1000) / 1000 },
    },
    predicted_classes: predicted,
  };
};
