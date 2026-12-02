import { config } from '../../config/env.js';
import { sendSuccess } from '../../common/utils/response.js';
import { MEDICAL_DISCLAIMER, RESULT_MESSAGES } from './scan.interpreter.js';
import * as scansService from './scans.service.js';

export const toPublicScan = (scan) => ({
  id: scan.id ?? (scan._id ? String(scan._id) : null),
  result: scan.result,
  isAnemic: scan.isAnemic ?? null,
  confidence: scan.confidence ?? null,
  classConfidences: {
    anemia: scan.classConfidences?.anemia ?? null,
    nonAnemia: scan.classConfidences?.nonAnemia ?? null,
  },
  eyeDetectionConfidence: scan.eyeDetectionConfidence ?? null,
  // true for results produced by the development mock or the demo seed, never by the real model
  simulated: /^(mock|seed)\//.test(scan.models?.anemia ?? ''),
  message: RESULT_MESSAGES[scan.result],
  createdAt: scan.createdAt ?? null,
});

/** In mock mode the frontend can force a result with `X-Mock-Result`; ignored otherwise. */
export const mockScenarioFrom = (req) => (config.roboflow.mock ? req.get('x-mock-result') : undefined);

export const createScan = async (req, res) => {
  const { scan } = await scansService.analyzeImage(req.file.buffer, {
    userId: req.user._id,
    mockScenario: mockScenarioFrom(req),
  });
  sendSuccess(res, {
    status: 201,
    message: RESULT_MESSAGES[scan.result],
    data: { scan: toPublicScan(scan), disclaimer: MEDICAL_DISCLAIMER },
  });
};

export const listScans = async (req, res) => {
  const { items, meta } = await scansService.listScans(req.user._id, req.validated.query);
  sendSuccess(res, { data: { scans: items.map(toPublicScan) }, meta });
};

export const getSummary = async (req, res) => {
  const summary = await scansService.getSummary(req.user._id);
  sendSuccess(res, {
    data: {
      totalScans: summary.totalScans,
      anemiaResults: summary.anemiaResults,
      latestScan: summary.latestScan ? toPublicScan(summary.latestScan) : null,
    },
  });
};

export const getTrend = async (req, res) => {
  sendSuccess(res, { data: await scansService.getTrend(req.user._id, req.validated.query) });
};

export const getScan = async (req, res) => {
  const scan = await scansService.getScan(req.user._id, req.validated.params.scanId);
  sendSuccess(res, { data: { scan: toPublicScan(scan), disclaimer: MEDICAL_DISCLAIMER } });
};

export const deleteScan = async (req, res) => {
  await scansService.deleteScan(req.user._id, req.validated.params.scanId);
  sendSuccess(res, { message: 'Scan deleted' });
};
