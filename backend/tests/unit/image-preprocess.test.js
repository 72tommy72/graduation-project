import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { createGate, prepareForAnalysis } from '../../src/modules/scans/image-preprocess.js';
import { corruptJpegBuffer, pngBuffer } from '../helpers.js';

const solid = (width, height, extra = {}) =>
  sharp({ create: { width, height, channels: 3, background: { r: 200, g: 90, b: 100 } } }).jpeg(extra);

describe('prepareForAnalysis', () => {
  it('applies the EXIF orientation of phone photos', async () => {
    // Stored 20×10 with "rotate 90°" in EXIF: what the user saw on the phone is 10×20.
    const sideways = await solid(20, 10).withMetadata({ orientation: 6 }).toBuffer();
    const { buffer, width, height } = await prepareForAnalysis(sideways, { maxSide: 1024 });
    expect({ width, height }).toEqual({ width: 10, height: 20 });
    const meta = await sharp(buffer).metadata();
    expect(meta.orientation ?? 1).toBe(1);
  });

  it('downsizes large photos to the longest side, never upsizes small ones', async () => {
    const big = await solid(2000, 1500).toBuffer();
    expect(await prepareForAnalysis(big, { maxSide: 1024 })).toMatchObject({ width: 1024, height: 768 });
    const small = await solid(300, 200).toBuffer();
    expect(await prepareForAnalysis(small, { maxSide: 1024 })).toMatchObject({ width: 300, height: 200 });
  });

  it('removes metadata (location, device) before the photo leaves the server', async () => {
    const tagged = await solid(40, 30)
      .withMetadata({ exif: { IFD0: { Make: 'PhoneMaker', Model: 'Phone 9' } } })
      .toBuffer();
    expect((await sharp(tagged).metadata()).exif).toBeDefined();
    const { buffer } = await prepareForAnalysis(tagged, { maxSide: 1024 });
    const meta = await sharp(buffer).metadata();
    expect(meta.exif).toBeUndefined();
    expect(meta.format).toBe('jpeg');
  });

  it('converts transparent PNGs to JPEG on white', async () => {
    const { buffer } = await prepareForAnalysis(pngBuffer(), { maxSide: 1024 });
    const meta = await sharp(buffer).metadata();
    expect(meta).toMatchObject({ format: 'jpeg', channels: 3 });
  });

  it('rejects files that look like images but cannot be decoded', async () => {
    await expect(prepareForAnalysis(corruptJpegBuffer(), { maxSide: 1024 })).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_IMAGE',
    });
  });

  it('refuses photos above the pixel limit from their header, without decoding them', async () => {
    const photo = await solid(300, 200).toBuffer();
    await expect(prepareForAnalysis(photo, { maxSide: 1024, maxPixels: 50_000 })).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_IMAGE',
      message: expect.stringMatching(/resolution is too high/),
    });
    await expect(prepareForAnalysis(photo, { maxSide: 1024, maxPixels: 60_000 })).resolves.toMatchObject({
      width: 300,
    });
  });

  it('refuses decompression bombs instead of decoding them', async () => {
    // 10000×10000 single-colour PNG: tiny file, 100 MP once decoded.
    const bomb = await sharp({
      create: { width: 10000, height: 10000, channels: 3, background: '#000' },
      limitInputPixels: false,
    })
      .png({ compressionLevel: 9 })
      .toBuffer();
    expect(bomb.length).toBeLessThan(1024 * 1024);
    await expect(prepareForAnalysis(bomb, { maxSide: 1024 })).rejects.toMatchObject({
      code: 'INVALID_IMAGE',
    });
  });
});

describe('createGate', () => {
  it('runs a limited number of tasks at once, queues a few, and rejects the rest with 503', async () => {
    const gate = createGate({ concurrency: 2, maxQueue: 1 });
    const releases = [];
    const started = [];
    const task = (id) => () =>
      new Promise((resolve) => {
        started.push(id);
        releases.push(() => resolve(id));
      });

    const a = gate.run(task('a'));
    const b = gate.run(task('b'));
    const c = gate.run(task('c')); // queued
    await expect(gate.run(task('d'))).rejects.toMatchObject({ statusCode: 503, code: 'SERVER_BUSY' });
    await Promise.resolve();
    expect(started).toEqual(['a', 'b']);
    expect(gate.stats()).toEqual({ active: 2, waiting: 1 });

    releases[0]();
    await expect(a).resolves.toBe('a');
    await new Promise((resolve) => setImmediate(resolve));
    expect(started).toEqual(['a', 'b', 'c']);
    expect(gate.stats()).toEqual({ active: 2, waiting: 0 });

    releases[1]();
    releases[2]();
    await expect(Promise.all([b, c])).resolves.toEqual(['b', 'c']);
    expect(gate.stats()).toEqual({ active: 0, waiting: 0 });
  });

  it('frees the slot when a task fails', async () => {
    const gate = createGate({ concurrency: 1, maxQueue: 0 });
    await expect(gate.run(async () => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
    await expect(gate.run(async () => 'ok')).resolves.toBe('ok');
  });
});
