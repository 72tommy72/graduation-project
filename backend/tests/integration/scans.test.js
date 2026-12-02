import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/modules/scans/roboflow.client.js', () => ({
  detectConjunctiva: vi.fn(),
  classifyAnemia: vi.fn(),
  modelIds: () => ({ eye: 'conjunctiva-ni8kz/2', anemia: 'anemia-detection-kfskz/1' }),
}));

import { classifyAnemia, detectConjunctiva } from '../../src/modules/scans/roboflow.client.js';
import { AppError } from '../../src/common/errors/AppError.js';
import { Scan } from '../../src/modules/scans/scan.model.js';
import {
  api,
  corruptJpegBuffer,
  createLoggedInUser,
  expectError,
  jpegBuffer,
  pngBuffer,
  useTestDatabase,
} from '../helpers.js';

useTestDatabase();

const eyeFound = { predictions: [{ class: 'conjunctiva', confidence: 0.93 }] };
const classification = (predicted, anemia, nonAnemia) => ({
  predictions: { anemia: { confidence: anemia }, non_anemia: { confidence: nonAnemia } },
  predicted_classes: predicted,
});

const upload = (auth, buffer = jpegBuffer()) =>
  api()
    .post('/api/v2/scans')
    .set(auth)
    .attach('image', buffer, { filename: 'eye.jpg', contentType: 'image/jpeg' });

beforeEach(() => {
  vi.clearAllMocks();
  detectConjunctiva.mockResolvedValue(eyeFound);
  classifyAnemia.mockResolvedValue(classification(['non_anemia'], 0.12, 0.88));
});

describe('POST /api/v2/scans', () => {
  it('requires authentication', async () => {
    expectError(await api().post('/api/v2/scans'), 401, 'TOKEN_MISSING');
  });

  it('analyses the image, stores the result and returns a disclaimer', async () => {
    const { auth, user } = await createLoggedInUser();
    classifyAnemia.mockResolvedValue(classification(['anemia'], 0.91, 0.09));

    const res = await upload(auth).expect(201);
    expect(res.body.data.scan).toMatchObject({
      result: 'anemia',
      isAnemic: true,
      confidence: 0.91,
      eyeDetectionConfidence: 0.93,
    });
    expect(res.body.data.disclaimer).toMatch(/not a medical diagnosis/);

    const stored = await Scan.findOne({ user: user.id }).lean();
    expect(stored.result).toBe('anemia');
    expect(stored.models.anemia).toBe('anemia-detection-kfskz/1');
    expect(stored).not.toHaveProperty('image');

    // The photo is normalised (re-encoded JPEG, no metadata) and the same bytes go to both models.
    const sentBody = detectConjunctiva.mock.calls[0][0];
    expect(classifyAnemia.mock.calls[0][0]).toBe(sentBody);
    const sent = Buffer.from(sentBody, 'base64');
    expect(sent.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
    expect(sent.equals(jpegBuffer())).toBe(false);
  });

  it('returns 422 and skips classification when the photo is not an eye', async () => {
    const { auth } = await createLoggedInUser();
    detectConjunctiva.mockResolvedValue({ predictions: [] });
    expectError(await upload(auth), 422, 'NOT_AN_EYE_IMAGE');
    expect(classifyAnemia).not.toHaveBeenCalled();
    expect(await Scan.countDocuments({})).toBe(0);
  });

  it('validates the upload before calling the paid model', async () => {
    const { auth } = await createLoggedInUser();
    expectError(await api().post('/api/v2/scans').set(auth), 400, 'IMAGE_REQUIRED');
    expectError(
      await api()
        .post('/api/v2/scans')
        .set(auth)
        .attach('image', Buffer.from('%PDF-1.7'), { filename: 'x.jpg', contentType: 'image/jpeg' }),
      400,
      'INVALID_IMAGE',
    );
    expectError(
      await api()
        .post('/api/v2/scans')
        .set(auth)
        .attach('photo', pngBuffer(), { filename: 'x.png', contentType: 'image/png' }),
      400,
    );
    expect(detectConjunctiva).not.toHaveBeenCalled();
  });

  it('rejects images that cannot be decoded before calling the models', async () => {
    const { auth } = await createLoggedInUser();
    expectError(await upload(auth, corruptJpegBuffer()), 400, 'INVALID_IMAGE');
    expect(detectConjunctiva).not.toHaveBeenCalled();
  });

  it('requires a confident eyelid detection and a confident classification', async () => {
    const { auth } = await createLoggedInUser();
    detectConjunctiva.mockResolvedValueOnce({ predictions: [{ class: 'conjunctiva', confidence: 0.3 }] });
    expectError(await upload(auth), 422, 'NOT_AN_EYE_IMAGE');
    expect(classifyAnemia).not.toHaveBeenCalled();

    classifyAnemia.mockResolvedValueOnce(classification(['anemia'], 0.55, 0.45));
    const borderline = await upload(auth).expect(201);
    expect(borderline.body.data.scan).toMatchObject({
      result: 'inconclusive',
      isAnemic: null,
      confidence: null,
    });
    expect(borderline.body.data.scan.classConfidences).toEqual({ anemia: 0.55, nonAnemia: 0.45 });
  });

  it('never sends Roboflow diagnostics (reason, body) to API clients', async () => {
    const { auth } = await createLoggedInUser();
    const failure = new AppError('The analysis service returned an error', 502, 'UPSTREAM_ERROR');
    failure.upstream = { status: 401, reason: 'Roboflow rejected the API key', body: 'secret-diagnostic' };
    detectConjunctiva.mockRejectedValueOnce(failure);
    const res = await upload(auth);
    expectError(res, 502, 'UPSTREAM_ERROR');
    expect(res.text).not.toMatch(/secret-diagnostic|rejected the API key|upstream/);
  });

  it('propagates upstream failures as 502/503/504 responses (mapping itself is unit-tested)', async () => {
    const { auth } = await createLoggedInUser();
    detectConjunctiva.mockRejectedValueOnce(
      new AppError('The analysis service is unreachable', 502, 'UPSTREAM_ERROR'),
    );
    expectError(await upload(auth), 502, 'UPSTREAM_ERROR');

    detectConjunctiva.mockRejectedValueOnce(new AppError('timeout', 504, 'UPSTREAM_TIMEOUT'));
    expectError(await upload(auth), 504, 'UPSTREAM_TIMEOUT');

    detectConjunctiva.mockRejectedValueOnce(new AppError('not configured', 503, 'FEATURE_NOT_CONFIGURED'));
    expectError(await upload(auth), 503, 'FEATURE_NOT_CONFIGURED');
  });
});

describe('scan history', () => {
  const seed = async (userId, results) => {
    const base = Date.now();
    await Scan.insertMany(
      results.map((result, i) => ({
        user: userId,
        result,
        isAnemic: result === 'anemia' ? true : result === 'non_anemia' ? false : null,
        createdAt: new Date(base - (results.length - i) * 1000),
      })),
    );
  };

  it('pages through the user scans newest first', async () => {
    const { auth, user } = await createLoggedInUser();
    await seed(
      user.id,
      Array.from({ length: 25 }, (_, i) => (i % 5 === 0 ? 'anemia' : 'non_anemia')),
    );

    const page1 = await api().get('/api/v2/scans?limit=10').set(auth).expect(200);
    expect(page1.body.data.scans).toHaveLength(10);
    expect(page1.body.meta).toEqual({ page: 1, limit: 10, total: 25, totalPages: 3, hasNextPage: true });
    const dates = page1.body.data.scans.map((s) => new Date(s.createdAt).getTime());
    expect([...dates].sort((a, b) => b - a)).toEqual(dates);

    const page3 = await api().get('/api/v2/scans?limit=10&page=3').set(auth).expect(200);
    expect(page3.body.data.scans).toHaveLength(5);
    expect(page3.body.meta.hasNextPage).toBe(false);

    const onlyAnemia = await api().get('/api/v2/scans?result=anemia').set(auth).expect(200);
    expect(onlyAnemia.body.meta.total).toBe(5);
  });

  it('caps the page size and validates query params', async () => {
    const { auth } = await createLoggedInUser();
    expectError(await api().get('/api/v2/scans?limit=500').set(auth), 400, 'VALIDATION_ERROR');
    expectError(await api().get('/api/v2/scans?result=maybe').set(auth), 400, 'VALIDATION_ERROR');
  });

  it('returns a summary for the home screen', async () => {
    const { auth, user } = await createLoggedInUser();
    const empty = await api().get('/api/v2/scans/summary').set(auth).expect(200);
    expect(empty.body.data).toEqual({ totalScans: 0, anemiaResults: 0, latestScan: null });

    await seed(user.id, ['anemia', 'non_anemia', 'inconclusive']);
    const res = await api().get('/api/v2/scans/summary').set(auth).expect(200);
    expect(res.body.data.totalScans).toBe(3);
    expect(res.body.data.anemiaResults).toBe(1);
    expect(res.body.data.latestScan.result).toBe('inconclusive');
  });

  it("never exposes or deletes another user's scan (IDOR)", async () => {
    const alice = await createLoggedInUser();
    const bob = await createLoggedInUser();
    const [aliceScan] = await Scan.insertMany([{ user: alice.user.id, result: 'anemia', isAnemic: true }]);

    await api().get(`/api/v2/scans/${aliceScan.id}`).set(alice.auth).expect(200);
    expectError(await api().get(`/api/v2/scans/${aliceScan.id}`).set(bob.auth), 404, 'NOT_FOUND');
    expectError(await api().delete(`/api/v2/scans/${aliceScan.id}`).set(bob.auth), 404, 'NOT_FOUND');
    const bobList = await api().get('/api/v2/scans').set(bob.auth).expect(200);
    expect(bobList.body.data.scans).toHaveLength(0);

    await api().delete(`/api/v2/scans/${aliceScan.id}`).set(alice.auth).expect(200);
    expect(await Scan.countDocuments({})).toBe(0);
  });

  it('rejects malformed ids with 400', async () => {
    const { auth } = await createLoggedInUser();
    expectError(await api().get('/api/v2/scans/not-an-id').set(auth), 400, 'VALIDATION_ERROR');
  });
});
