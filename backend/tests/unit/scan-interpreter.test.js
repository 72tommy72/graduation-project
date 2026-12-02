import { describe, expect, it } from 'vitest';
import { interpretClassification, interpretEyeDetection } from '../../src/modules/scans/scan.interpreter.js';

const multiLabel = (predicted, anemia = 0.8, nonAnemia = 0.2) => ({
  predictions: { anemia: { confidence: anemia }, non_anemia: { confidence: nonAnemia } },
  predicted_classes: predicted,
});

describe('interpretEyeDetection', () => {
  it('returns the best detection confidence', () => {
    expect(interpretEyeDetection({ predictions: [{ confidence: 0.4 }, { confidence: 0.9 }] })).toBe(0.9);
  });

  it('returns null when nothing was detected or the response is malformed', () => {
    expect(interpretEyeDetection({ predictions: [] })).toBeNull();
    expect(interpretEyeDetection(undefined)).toBeNull();
    expect(interpretEyeDetection({})).toBeNull();
  });
});

describe('interpretClassification', () => {
  it('reports anemia with the anemia confidence', () => {
    expect(interpretClassification(multiLabel(['anemia'], 0.91, 0.09))).toEqual({
      result: 'anemia',
      isAnemic: true,
      confidence: 0.91,
      classConfidences: { anemia: 0.91, nonAnemia: 0.09 },
    });
  });

  it('reports non-anemia with the non-anemia confidence', () => {
    const r = interpretClassification(multiLabel(['non_anemia'], 0.1, 0.88));
    expect(r.result).toBe('non_anemia');
    expect(r.isAnemic).toBe(false);
    expect(r.confidence).toBe(0.88);
  });

  it('keeps the v1 rule: both classes means inconclusive', () => {
    const r = interpretClassification(multiLabel(['anemia', 'non_anemia'], 0.6, 0.55));
    expect(r.result).toBe('inconclusive');
    expect(r.isAnemic).toBeNull();
    expect(r.confidence).toBeNull();
  });

  it('treats "no class above threshold" as inconclusive, not as healthy (v1 bug)', () => {
    const r = interpretClassification(multiLabel([], 0.3, 0.3));
    expect(r.result).toBe('inconclusive');
    expect(r.isAnemic).toBeNull();
  });

  it('supports the single-label response format', () => {
    const r = interpretClassification({
      top: 'anemia',
      confidence: 0.77,
      predictions: [
        { class: 'anemia', confidence: 0.77 },
        { class: 'non_anemia', confidence: 0.23 },
      ],
    });
    expect(r).toMatchObject({ result: 'anemia', confidence: 0.77, classConfidences: { nonAnemia: 0.23 } });
  });

  it('never throws on unexpected payloads', () => {
    expect(interpretClassification(null).result).toBe('inconclusive');
    expect(interpretClassification({ predicted_classes: 'anemia' }).result).toBe('inconclusive');
  });

  it('turns borderline answers into "inconclusive" below the minimum confidence', () => {
    const borderline = multiLabel(['anemia'], 0.55, 0.45);
    expect(interpretClassification(borderline).result).toBe('anemia'); // no minimum = v1 rule
    expect(interpretClassification(borderline, { minConfidence: 0.6 })).toMatchObject({
      result: 'inconclusive',
      isAnemic: null,
      confidence: null,
      classConfidences: { anemia: 0.55, nonAnemia: 0.45 },
    });
    expect(
      interpretClassification(multiLabel(['non_anemia'], 0.42, 0.58), { minConfidence: 0.6 }).result,
    ).toBe('inconclusive');
    expect(interpretClassification(multiLabel(['anemia'], 0.61, 0.39), { minConfidence: 0.6 })).toMatchObject(
      { result: 'anemia', confidence: 0.61 },
    );
    // Unknown confidence: kept without a minimum (v1), inconclusive with one (fail closed).
    expect(interpretClassification({ predicted_classes: ['anemia'] }).result).toBe('anemia');
    expect(interpretClassification({ predicted_classes: ['anemia'] }, { minConfidence: 0.6 }).result).toBe(
      'inconclusive',
    );
  });
});
