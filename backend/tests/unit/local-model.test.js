import { describe, expect, it } from 'vitest';
import { interpretClassification } from '../../src/modules/scans/scan.interpreter.js';

describe('local fix4 response shape', () => {
  it('maps probability >= threshold to anemia and below to non_anemia', () => {
    const mk = (p, thr = 0.4) => ({
      predictions: { anemia: { confidence: p }, non_anemia: { confidence: 1 - p } },
      predicted_classes: [p >= thr ? 'anemia' : 'non_anemia'],
    });
    expect(interpretClassification(mk(0.7)).result).toBe('anemia');
    expect(interpretClassification(mk(0.1)).result).toBe('non_anemia');
  });
});
