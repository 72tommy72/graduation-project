import { config } from '../../config/env.js';
import { AppError, ErrorCodes } from '../../common/errors/AppError.js';

/**
 * Local fix4 model (ml/server.py). One HTTP call returns both facts the pipeline needs:
 * whether a conjunctiva was found and the anemia probability. The result is converted to the
 * same response shapes the Roboflow models use, so scan.interpreter.js is unchanged.
 */
export const callLocalModel = async (imageBase64, deadline) => {
  const remaining = Math.max(1000, deadline - Date.now());
  let response;
  try {
    response = await fetch(new URL('/predict', config.localModel.url), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: imageBase64 }),
      signal: AbortSignal.timeout(remaining),
    });
  } catch (err) {
    const timeout = err?.name === 'TimeoutError' || err?.name === 'AbortError';
    const e = new AppError(
      timeout ? 'The analysis service took too long to respond' : 'The analysis service is unreachable',
      timeout ? 504 : 502,
      timeout ? ErrorCodes.UPSTREAM_TIMEOUT : ErrorCodes.UPSTREAM_ERROR,
    );
    e.upstream = { model: 'local-fix4', reason: `Is ml/server.py running at ${config.localModel.url}? (${err?.cause?.code ?? err?.message})` };
    throw e;
  }
  if (!response.ok) {
    const e = new AppError('The analysis service returned an error', 502, ErrorCodes.UPSTREAM_ERROR);
    e.upstream = { model: 'local-fix4', status: response.status };
    throw e;
  }
  const data = await response.json();
  const p = typeof data.probability === 'number' ? data.probability : null;
  const thr = typeof data.threshold === 'number' ? data.threshold : 0.4;

  const eye = data.found
    ? { predictions: [{ class: 'conjunctiva', confidence: 1 }] }
    : { predictions: [] };
  const anemia =
    p === null
      ? { predictions: {}, predicted_classes: [] }
      : {
          predictions: { anemia: { confidence: p }, non_anemia: { confidence: 1 - p } },
          predicted_classes: [p >= thr ? 'anemia' : 'non_anemia'],
          probability: p,
        };
  return { eye, anemia };
};
