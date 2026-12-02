import { AppError, ErrorCodes } from '../../common/errors/AppError.js';
import { buildPageMeta, toSkip } from '../../common/utils/pagination.js';
import { Scan, SCAN_RESULTS } from './scan.model.js';
import { config } from '../../config/env.js';
import { classifyAnemia, detectConjunctiva, modelIds } from './roboflow.client.js';
import { prepareForAnalysis } from './image-preprocess.js';
import { interpretClassification, interpretEyeDetection } from './scan.interpreter.js';
import { callLocalModel } from './local-model.client.js';
import { buildTrend, createZone, trendWindowStart } from './scan.trend.js';

/**
 * Runs the two-step analysis. Persists the result only for authenticated users (the legacy
 * anonymous endpoint gets a result but no history).
 *
 * `mockScenario` (development mock only) forces a result — see roboflow.mock.js.
 *
 * @returns {{ scan: object, raw: object }} `raw` is the classifier response, used only by the
 *          legacy endpoint which exposed it as `metadata`.
 */
export const analyzeImage = async (imageBuffer, { userId, mockScenario } = {}) => {
  const { eyeMinConfidence, anemiaMinConfidence, imageMaxSide } = config.roboflow;
  const prepared = await prepareForAnalysis(imageBuffer, { maxSide: imageMaxSide });
  const imageBase64 = prepared.buffer.toString('base64');
  // One time budget for both models, so a slow Roboflow never outlives the HTTP request.
  const deadline = Date.now() + config.roboflow.timeoutMs;

  const local = config.modelProvider === 'local' && !config.roboflow.mock;
  let eyeConfidence;
  let raw;
  if (local) {
    const out = await callLocalModel(imageBase64, deadline);
    eyeConfidence = interpretEyeDetection(out.eye);
    if (eyeConfidence === null) {
      throw AppError.unprocessable(
        'The photo does not look like the inner lower eyelid. Pull the eyelid down gently and try again in good light.',
        ErrorCodes.NOT_AN_EYE_IMAGE,
      );
    }
    raw = out.anemia;
  } else {
    eyeConfidence = interpretEyeDetection(
      await detectConjunctiva(imageBase64, { mockScenario, deadline }),
    );
    if (eyeConfidence === null || eyeConfidence < eyeMinConfidence) {
      throw AppError.unprocessable(
        'The photo does not look like the inner lower eyelid. Pull the eyelid down gently and try again in good light.',
        ErrorCodes.NOT_AN_EYE_IMAGE,
      );
    }
    raw = await classifyAnemia(imageBase64, { mockScenario, deadline });
  }
  const interpretation = interpretClassification(raw, {
    minConfidence: local ? config.localModel.minConfidence : anemiaMinConfidence,
  });
  const doc = {
    ...interpretation,
    eyeDetectionConfidence: eyeConfidence,
    models: local ? { eye: 'local/fix4', anemia: 'local/fix4' } : modelIds(),
  };

  if (!userId) {
    return { scan: { ...doc, id: null, createdAt: new Date() }, raw };
  }
  const saved = await Scan.create({ ...doc, user: userId });
  return { scan: saved, raw };
};

/** Owner-scoped queries: another user's scan id behaves exactly like a missing one (no IDOR). */
export const listScans = async (userId, { page, limit, result }) => {
  const filter = { user: userId };
  if (result) filter.result = result;

  const [items, total] = await Promise.all([
    Scan.find(filter).sort({ createdAt: -1, _id: -1 }).skip(toSkip({ page, limit })).limit(limit).lean(),
    Scan.countDocuments(filter),
  ]);
  return { items, meta: buildPageMeta({ page, limit, total }) };
};

export const getScan = async (userId, scanId) => {
  const scan = await Scan.findOne({ _id: scanId, user: userId }).lean();
  if (!scan) throw AppError.notFound('Scan not found');
  return scan;
};

export const deleteScan = async (userId, scanId) => {
  const { deletedCount } = await Scan.deleteOne({ _id: scanId, user: userId });
  if (deletedCount !== 1) throw AppError.notFound('Scan not found');
};

/** Small per-user summary for the home screen. */
export const getSummary = async (userId) => {
  const [total, latest, anemiaCount] = await Promise.all([
    Scan.countDocuments({ user: userId }),
    Scan.findOne({ user: userId }).sort({ createdAt: -1, _id: -1 }).lean(),
    Scan.countDocuments({ user: userId, result: SCAN_RESULTS.ANEMIA }),
  ]);
  return { totalScans: total, anemiaResults: anemiaCount, latestScan: latest };
};

/** Week/month buckets of the user's results over the last `days` days (for charts). */
export const getTrend = async (userId, { days, bucket, tz, tzOffset }, now = new Date()) => {
  const options = { now, days, bucket, zone: createZone({ timeZone: tz, offsetMinutes: tzOffset }) };
  const scans = await Scan.find({ user: userId, createdAt: { $gte: trendWindowStart(options) } })
    .select('result createdAt classConfidences')
    .lean();
  return buildTrend(scans, options);
};
