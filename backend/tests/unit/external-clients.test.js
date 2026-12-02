import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('cloudinary', () => {
  const uploader = {
    upload_stream: vi.fn(),
    destroy: vi.fn(async () => ({ result: 'ok' })),
  };
  return { v2: { config: vi.fn(), uploader } };
});

import { v2 as cloudinary } from 'cloudinary';
import { config } from '../../src/config/env.js';
import {
  classifyAnemia,
  describeUpstreamStatus,
  detectConjunctiva,
  modelIds,
  realModels,
} from '../../src/modules/scans/roboflow.client.js';
import { deleteAsset, uploadAvatar } from '../../src/common/services/media-storage.js';

const jsonResponse = (body, init = {}) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
    ...init,
  });

describe('roboflow client', () => {
  const originalKey = config.roboflow.apiKey;
  const originalMock = config.roboflow.mock;

  afterEach(() => {
    vi.unstubAllGlobals();
    config.roboflow.apiKey = originalKey;
    config.roboflow.mock = originalMock;
  });

  it('posts the base64 image to the Serverless API with the api key and a timeout signal', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ predictions: [] }));
    vi.stubGlobal('fetch', fetchMock);

    await detectConjunctiva('aGVsbG8=');
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(
      /^https:\/\/serverless\.roboflow\.com\/conjunctiva-ni8kz\/2\?api_key=test-roboflow-key$/,
    );
    expect(init).toMatchObject({ method: 'POST', body: 'aGVsbG8=' });
    expect(init.headers['Content-Type']).toBe('application/x-www-form-urlencoded');
    expect(init.signal).toBeInstanceOf(AbortSignal);

    await classifyAnemia('aGVsbG8=');
    expect(String(fetchMock.mock.calls[1][0])).toMatch(
      /^https:\/\/serverless\.roboflow\.com\/anemia-detection-kfskz\/1\?/,
    );
  });

  it('returns parsed JSON on success', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ predicted_classes: ['anemia'] })),
    );
    await expect(classifyAnemia('x')).resolves.toEqual({ predicted_classes: ['anemia'] });
  });

  it('maps timeouts to 504 without retrying', async () => {
    const fetchMock = vi.fn(async () => {
      throw Object.assign(new Error('timed out'), { name: 'TimeoutError' });
    });
    vi.stubGlobal('fetch', fetchMock);
    await expect(detectConjunctiva('x')).rejects.toMatchObject({ statusCode: 504, code: 'UPSTREAM_TIMEOUT' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries once on network errors and 5xx, and succeeds when the retry does', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(jsonResponse({ predictions: [{ confidence: 0.9 }] }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(detectConjunctiva('x')).resolves.toEqual({ predictions: [{ confidence: 0.9 }] });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const failing = vi.fn(async () => new Response('{"message":"oops"}', { status: 503 }));
    vi.stubGlobal('fetch', failing);
    await expect(detectConjunctiva('x')).rejects.toMatchObject({
      statusCode: 502,
      code: 'UPSTREAM_ERROR',
      upstream: { status: 503, body: '{"message":"oops"}' },
    });
    expect(failing).toHaveBeenCalledTimes(2);
  });

  it('explains rejected keys and missing models without retrying (details stay server-side)', async () => {
    const unauthorized = vi.fn(async () => new Response('{"message":"invalid key"}', { status: 401 }));
    vi.stubGlobal('fetch', unauthorized);
    const keyError = await detectConjunctiva('x').catch((e) => e);
    expect(keyError).toMatchObject({ statusCode: 502, code: 'UPSTREAM_ERROR' });
    expect(keyError.message).toBe('The analysis service returned an error');
    expect(keyError.upstream.reason).toMatch(/rejected the API key/);
    expect(unauthorized).toHaveBeenCalledTimes(1);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{"message":"Model not found"}', { status: 404 })),
    );
    const missing = await classifyAnemia('x').catch((e) => e);
    expect(missing.upstream).toMatchObject({ model: 'anemia-classifier', status: 404 });
    expect(missing.upstream.reason).toMatch(/Model not found/);
  });

  it('gives every attempt its own timeout and never retries past the analysis budget', async () => {
    const failing = vi.fn(async () => new Response('down', { status: 502 }));
    vi.stubGlobal('fetch', failing);
    await expect(detectConjunctiva('x', { deadline: Date.now() + 10_000 })).rejects.toMatchObject({
      statusCode: 502,
    });
    expect(failing).toHaveBeenCalledTimes(2);
    const [first, second] = failing.mock.calls.map(([, init]) => init.signal);
    expect(first).not.toBe(second);

    // Less than the minimum retry budget left: fail fast instead of outliving the request.
    failing.mockClear();
    await expect(detectConjunctiva('x', { deadline: Date.now() + 2000 })).rejects.toMatchObject({
      statusCode: 502,
    });
    expect(failing).toHaveBeenCalledTimes(1);

    // Budget already spent (e.g. by the first model): 504 without calling Roboflow.
    failing.mockClear();
    await expect(classifyAnemia('x', { deadline: Date.now() - 1 })).rejects.toMatchObject({
      statusCode: 504,
      code: 'UPSTREAM_TIMEOUT',
    });
    expect(failing).not.toHaveBeenCalled();
  });

  it('reports a body that stalls after the headers as a timeout, not as bad JSON', async () => {
    const stalled = new Response('{}', { status: 200 });
    stalled.json = async () => {
      throw Object.assign(new Error('aborted'), { name: 'TimeoutError' });
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => stalled),
    );
    await expect(classifyAnemia('x')).rejects.toMatchObject({ statusCode: 504, code: 'UPSTREAM_TIMEOUT' });
  });

  it('maps quota and rate limits to 503 UPSTREAM_BUSY', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('slow down', { status: 429 })),
    );
    await expect(classifyAnemia('x')).rejects.toMatchObject({ statusCode: 503, code: 'UPSTREAM_BUSY' });
  });

  it('maps bad JSON to 502', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html>', { status: 200 })),
    );
    await expect(detectConjunctiva('x')).rejects.toMatchObject({ statusCode: 502 });
  });

  it('describes every upstream status in plain words', () => {
    expect(describeUpstreamStatus(403)).toMatch(/API key/);
    expect(describeUpstreamStatus(402)).toMatch(/quota/);
    expect(describeUpstreamStatus(413)).toMatch(/too large/);
    expect(describeUpstreamStatus(500)).toMatch(/server error/);
    expect(describeUpstreamStatus(418)).toBe('Roboflow answered HTTP 418');
    // A network proxy's own 403 is not a key problem.
    expect(describeUpstreamStatus(403, 'Host not in allowlist: serverless.roboflow.com')).toMatch(
      /blocked by a proxy or firewall/,
    );
    expect(describeUpstreamStatus(407)).toMatch(/proxy/);
    // Only 403/407 can be a proxy block; a 502 page mentioning "proxy" is a server error.
    expect(describeUpstreamStatus(502, 'Bad gateway (proxy)')).toMatch(/server error/);
  });

  it('refuses to call the model without an API key (503)', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    config.roboflow.apiKey = undefined;
    await expect(detectConjunctiva('x')).rejects.toMatchObject({
      statusCode: 503,
      code: 'FEATURE_NOT_CONFIGURED',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('realModels always calls the hosted models, even in mock mode', async () => {
    config.roboflow.mock = true;
    const fetchMock = vi.fn(async () => jsonResponse({ predictions: [] }));
    vi.stubGlobal('fetch', fetchMock);
    await realModels.detectConjunctiva('x');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(modelIds()).toEqual({ eye: 'mock/conjunctiva', anemia: 'mock/anemia' });
  });

  it('derives model ids from the configured URLs', () => {
    expect(modelIds()).toEqual({ eye: 'conjunctiva-ni8kz/2', anemia: 'anemia-detection-kfskz/1' });
  });
});

describe('media storage', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => {
    config.cloudinary.enabled = true;
  });

  it('uploads avatars to a per-user public id with resizing', async () => {
    cloudinary.uploader.upload_stream.mockImplementation((options, callback) => ({
      end: () =>
        callback(null, {
          secure_url: 'https://res.cloudinary.com/x.jpg',
          public_id: `${options.folder}/${options.public_id}`,
        }),
    }));
    const result = await uploadAvatar(Buffer.from('img'), 'user123');
    expect(result).toEqual({ url: 'https://res.cloudinary.com/x.jpg', id: 'anemia-app/avatars/user123' });
    const options = cloudinary.uploader.upload_stream.mock.calls[0][0];
    expect(options).toMatchObject({ public_id: 'user123', overwrite: true, invalidate: true });
    expect(options.transformation[0]).toMatchObject({ width: 512, height: 512 });
  });

  it('turns provider errors into a 502', async () => {
    cloudinary.uploader.upload_stream.mockImplementation((options, callback) => ({
      end: () => callback(new Error('bad credentials')),
    }));
    await expect(uploadAvatar(Buffer.from('img'), 'u')).rejects.toMatchObject({ statusCode: 502 });
  });

  it('returns 503 when storage is not configured', async () => {
    config.cloudinary.enabled = false;
    expect(() => uploadAvatar(Buffer.from('img'), 'u')).toThrow(expect.objectContaining({ statusCode: 503 }));
  });

  it('deletes assets and ignores empty ids', async () => {
    await deleteAsset(null);
    expect(cloudinary.uploader.destroy).not.toHaveBeenCalled();
    await deleteAsset('anemia-app/avatars/u');
    expect(cloudinary.uploader.destroy).toHaveBeenCalledWith('anemia-app/avatars/u', { invalidate: true });
  });
});
