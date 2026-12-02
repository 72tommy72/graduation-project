import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { config } from '../../src/config/env.js';
import { runModelCheck } from '../../scripts/check-models.js';

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const eyeFound = json({ predictions: [{ class: 'conjunctiva', confidence: 0.91 }] });
const healthy = () =>
  json({
    predicted_classes: ['non_anemia'],
    predictions: { anemia: { confidence: 0.12 }, non_anemia: { confidence: 0.88 } },
  });

/** Routes stubbed fetch calls by model URL. */
const stubModels = ({ eye, anemia }) => {
  const fetchMock = vi.fn(async (url) => (String(url).includes('conjunctiva') ? eye() : anemia()));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const run = async (options = {}) => {
  const lines = [];
  const code = await runModelCheck({ ...options, log: (line) => lines.push(line) });
  return { code, output: lines.join('\n') };
};

describe('npm run model:check', () => {
  const original = { ...config.roboflow };
  let dir;
  let photo;

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'model-check-'));
    photo = join(dir, 'eyelid.jpg');
    await writeFile(
      photo,
      await sharp({ create: { width: 1600, height: 1200, channels: 3, background: '#c25a66' } })
        .jpeg()
        .toBuffer(),
    );
  });

  afterAll(() => rm(dir, { recursive: true, force: true }));

  afterEach(() => {
    vi.unstubAllGlobals();
    Object.assign(config.roboflow, original);
  });

  it('reports a healthy setup and the result the app would give for a real photo', async () => {
    const fetchMock = stubModels({ eye: () => eyeFound.clone(), anemia: healthy });
    const { code, output } = await run({ imagePath: photo });
    expect(code).toBe(0);
    expect(output).toMatch(/eyelid\.jpg \(1600×1200\)/);
    expect(output).toMatch(/Sent as:\s+1024×768 JPEG/);
    expect(output).toMatch(/Eye detector \(conjunctiva-ni8kz\/2\) … OK/);
    expect(output).toMatch(/best confidence 0\.91/);
    expect(output).toMatch(/app result: non_anemia \(0\.88\)/);
    expect(output).toMatch(/✓ Both models answered correctly/);
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/^https:\/\/serverless\.roboflow\.com\//);
  });

  it('uses a generated image when no photo is given', async () => {
    stubModels({ eye: () => json({ predictions: [] }), anemia: healthy });
    const { code, output } = await run();
    expect(code).toBe(0);
    expect(output).toMatch(/generated test image/);
    expect(output).toMatch(/expected for the generated image/);
  });

  it('explains a rejected key and a missing model', async () => {
    stubModels({
      eye: () => json({ message: 'This API key does not exist' }, 401),
      anemia: () => json({ message: 'Model not found' }, 404),
    });
    const { code, output } = await run();
    expect(code).toBe(1);
    expect(output).toMatch(/Eye detector .* FAILED/);
    expect(output).toMatch(/rejected the API key/);
    expect(output).toMatch(/Anemia classifier .* FAILED/);
    expect(output).toMatch(/Model not found: the project\/version does not exist/);
    expect(output).toMatch(/Response \(HTTP 404\): \{"message":"Model not found"\}/);
  });

  it('flags a retrained model whose classes are not named anemia / non_anemia', async () => {
    stubModels({
      eye: () => eyeFound.clone(),
      anemia: () =>
        json({
          predicted_classes: ['Anemic'],
          predictions: { Anemic: { confidence: 0.8 }, Normal: { confidence: 0.2 } },
        }),
    });
    const { code, output } = await run({ imagePath: photo });
    expect(code).toBe(1);
    expect(output).toMatch(/classes are Anemic, Normal/);
  });

  it('warns about mock mode and deprecated hosts, and stops without an API key', async () => {
    stubModels({ eye: () => eyeFound.clone(), anemia: healthy });
    config.roboflow.mock = true;
    config.roboflow.legacyHosts = ['detect.roboflow.com'];
    const warned = await run({ imagePath: photo });
    expect(warned.output).toMatch(/ROBOFLOW_MOCK=true/);
    expect(warned.output).toMatch(/detect\.roboflow\.com is deprecated/);
    expect(warned.code).toBe(0);

    config.roboflow.apiKey = undefined;
    const noKey = await run();
    expect(noKey.code).toBe(1);
    expect(noKey.output).toMatch(/ROBOFLOW_API_KEY is empty/);
  });

  it('refuses files that are not images', async () => {
    const notImage = join(dir, 'notes.txt');
    await writeFile(notImage, 'hello');
    const { code, output } = await run({ imagePath: notImage });
    expect(code).toBe(1);
    expect(output).toMatch(/is not a JPEG or PNG image/);
  });
});
