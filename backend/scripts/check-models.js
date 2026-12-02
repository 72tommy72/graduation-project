/**
 * Checks the real Roboflow models with the settings in your .env — run it whenever scans fail
 * or results look wrong:
 *
 *   npm run model:check                        # API key + both models, with a generated test image
 *   npm run model:check -- path/to/eyelid.jpg  # full analysis of one of your own photos
 *
 * It always calls the hosted models (even when ROBOFLOW_MOCK=true) and explains failures in
 * plain words: wrong API key, model deleted or owned by another workspace, quota, timeout,
 * unexpected class names. Nothing is stored. Exit code 0 when both models answered.
 */
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { config } from '../src/config/env.js';
import { detectImageType } from '../src/common/utils/image-signature.js';
import { prepareForAnalysis } from '../src/modules/scans/image-preprocess.js';
import { realModels } from '../src/modules/scans/roboflow.client.js';
import { interpretClassification, interpretEyeDetection } from '../src/modules/scans/scan.interpreter.js';

const EXPECTED_CLASSES = ['anemia', 'non_anemia'];

const fmt = (n) => (typeof n === 'number' ? n.toFixed(2) : '–');

/** Class names the classifier knows about, from either Roboflow response format. */
const classNames = (response) => {
  if (Array.isArray(response?.predictions)) return response.predictions.map((p) => p?.class).filter(Boolean);
  if (response?.predictions && typeof response.predictions === 'object')
    return Object.keys(response.predictions);
  return [];
};

const timed = async (fn) => {
  const started = performance.now();
  try {
    return { data: await fn(), ms: Math.round(performance.now() - started) };
  } catch (error) {
    return { error, ms: Math.round(performance.now() - started) };
  }
};

const explainFailure = (error, log) => {
  const upstream = error?.upstream;
  if (!upstream) {
    log(`      ${error?.message ?? error}`);
    return;
  }
  log(`      ${upstream.reason}`);
  if (upstream.body) log(`      Response (HTTP ${upstream.status}): ${upstream.body}`);
};

const loadImage = async (imagePath, log) => {
  if (!imagePath) {
    log('  Image:          generated test image (checks the key and that both models answer;');
    log('                  use your own eyelid photo to judge the results)');
    const buffer = await sharp({
      create: { width: 640, height: 480, channels: 3, background: { r: 196, g: 92, b: 104 } },
    })
      .jpeg()
      .toBuffer();
    return { buffer, generated: true };
  }
  const buffer = await readFile(imagePath);
  if (!detectImageType(buffer)) throw new Error(`${imagePath} is not a JPEG or PNG image`);
  const meta = await sharp(buffer).metadata();
  const rotated = meta.orientation && meta.orientation > 1 ? `, EXIF orientation ${meta.orientation}` : '';
  log(`  Image:          ${basename(imagePath)} (${meta.width}×${meta.height}${rotated})`);
  return { buffer, generated: false };
};

/**
 * @param {{ imagePath?: string, log?: (line: string) => void }} [options]
 * @returns {Promise<number>} process exit code
 */
export const runModelCheck = async ({ imagePath, log = console.log } = {}) => {
  const rf = config.roboflow;
  const realIds = {
    eye: new URL(rf.eyeModelUrl).pathname.replace(/^\//, ''),
    anemia: new URL(rf.anemiaModelUrl).pathname.replace(/^\//, ''),
  };

  log('Roboflow model check');
  log(`  Eye model:      ${rf.eyeModelUrl}`);
  log(`  Anemia model:   ${rf.anemiaModelUrl}`);
  log(`  Thresholds:     eye ≥ ${rf.eyeMinConfidence} · anemia result ≥ ${rf.anemiaMinConfidence}`);
  if (rf.mock) {
    log("! ROBOFLOW_MOCK=true: the API currently returns SIMULATED results, not the models' output.");
    log('  This check calls the real models anyway. Set ROBOFLOW_MOCK=false to use them in the app.');
  }
  for (const host of rf.legacyHosts) {
    log(`! ${host} is deprecated by Roboflow. Remove ROBOFLOW_EYE_MODEL_URL / ROBOFLOW_ANEMIA_MODEL_URL`);
    log('  from .env to use https://serverless.roboflow.com (same models, same key).');
  }
  if (!rf.apiKey) {
    log('✗ ROBOFLOW_API_KEY is empty. Copy the private API key from Roboflow → Settings → API Keys');
    log('  of the workspace that owns the models into .env, then run this again.');
    return 1;
  }

  let image;
  let prepared;
  try {
    image = await loadImage(imagePath, log);
    prepared = await prepareForAnalysis(image.buffer, { maxSide: rf.imageMaxSide });
  } catch (error) {
    log(`✗ ${error.message}`);
    return 1;
  }
  log(
    `  Sent as:        ${prepared.width}×${prepared.height} JPEG, ${Math.round(prepared.buffer.length / 1024)} KB`,
  );
  log('');

  const imageBase64 = prepared.buffer.toString('base64');
  let failed = false;

  // 1) Conjunctiva detector
  const eye = await timed(() => realModels.detectConjunctiva(imageBase64));
  let eyeConfidence = null;
  if (eye.error) {
    failed = true;
    log(`[1/2] Eye detector (${realIds.eye}) … FAILED after ${eye.ms} ms`);
    explainFailure(eye.error, log);
  } else {
    eyeConfidence = interpretEyeDetection(eye.data);
    const count = Array.isArray(eye.data?.predictions) ? eye.data.predictions.length : 0;
    log(`[1/2] Eye detector (${realIds.eye}) … OK in ${eye.ms} ms`);
    log(`      ${count} detection(s), best confidence ${fmt(eyeConfidence)}`);
    if (eyeConfidence !== null && eyeConfidence >= rf.eyeMinConfidence) {
      log('      → accepted as an inner-eyelid photo');
    } else if (image.generated) {
      log('      → no eyelid found (expected for the generated image: the model works)');
    } else {
      log('      → the app would answer 422 NOT_AN_EYE_IMAGE for this photo');
    }
  }

  // 2) Anemia classifier (called even without an eyelid, to check it is reachable)
  const cls = await timed(() => realModels.classifyAnemia(imageBase64));
  if (cls.error) {
    failed = true;
    log(`[2/2] Anemia classifier (${realIds.anemia}) … FAILED after ${cls.ms} ms`);
    explainFailure(cls.error, log);
  } else {
    const names = classNames(cls.data);
    const result = interpretClassification(cls.data, { minConfidence: rf.anemiaMinConfidence });
    const predicted = Array.isArray(cls.data?.predicted_classes)
      ? cls.data.predicted_classes
      : cls.data?.top
        ? [cls.data.top]
        : [];
    log(`[2/2] Anemia classifier (${realIds.anemia}) … OK in ${cls.ms} ms`);
    log(
      `      predicted: ${predicted.join(', ') || 'none'} · anemia ${fmt(result.classConfidences.anemia)} · non_anemia ${fmt(result.classConfidences.nonAnemia)}`,
    );
    const unexpected = names.filter((n) => !EXPECTED_CLASSES.includes(n));
    if (unexpected.length) {
      failed = true;
      log(
        `✗ The model's classes are ${names.join(', ')}; the API expects exactly "anemia" and "non_anemia".`,
      );
      log('  Rename the classes in Roboflow (or retrain) so results are not always "inconclusive".');
    } else if (!image.generated) {
      const accepted = eyeConfidence !== null && eyeConfidence >= rf.eyeMinConfidence;
      log(
        accepted
          ? `      → app result: ${result.result}${result.confidence === null ? '' : ` (${fmt(result.confidence)})`}`
          : '      → app result: not analysed (no eyelid detected)',
      );
    }
  }

  log('');
  log(failed ? '✗ Problems found — see above.' : '✓ Both models answered correctly.');
  return failed ? 1 : 0;
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  runModelCheck({ imagePath: process.argv.slice(2).find((a) => !a.startsWith('--')) })
    .then((code) => process.exit(code))
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}
