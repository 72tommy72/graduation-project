import { describe, expect, it } from 'vitest';
import { hashCode, numericCode, randomToken, safeEqual, sha256 } from '../../src/common/utils/crypto.js';
import { detectImageType } from '../../src/common/utils/image-signature.js';
import { escapeHtml } from '../../src/common/utils/response.js';
import { buildPageMeta, toSkip } from '../../src/common/utils/pagination.js';
import { jpegBuffer, pngBuffer } from '../helpers.js';

describe('crypto utils', () => {
  it('creates unique url-safe tokens', () => {
    const a = randomToken();
    const b = randomToken();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]{40,}$/);
  });

  it('creates zero-padded numeric codes of the requested length', () => {
    for (let i = 0; i < 200; i += 1) expect(numericCode(6)).toMatch(/^\d{6}$/);
  });

  it('hashes deterministically and keyed hashes differ from plain hashes', () => {
    expect(sha256('abc')).toBe(sha256('abc'));
    expect(hashCode('123456')).toBe(hashCode('123456'));
    expect(hashCode('123456')).not.toBe(sha256('123456'));
  });

  it('compares strings safely', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
    expect(safeEqual(undefined, 'abc')).toBe(false);
  });
});

describe('image signature detection', () => {
  it('recognises PNG and JPEG by their bytes', () => {
    expect(detectImageType(pngBuffer())).toBe('image/png');
    expect(detectImageType(jpegBuffer())).toBe('image/jpeg');
  });

  it('rejects anything else, whatever it claims to be', () => {
    expect(detectImageType(Buffer.from('<?php echo 1; ?>'))).toBeNull();
    expect(detectImageType(Buffer.from('GIF89a'))).toBeNull();
    expect(detectImageType(Buffer.alloc(2))).toBeNull();
    expect(detectImageType('not a buffer')).toBeNull();
  });
});

describe('response and pagination helpers', () => {
  it('escapes HTML special characters', () => {
    expect(escapeHtml(`<script>"x"&'y'</script>`)).toBe(
      '&lt;script&gt;&quot;x&quot;&amp;&#39;y&#39;&lt;/script&gt;',
    );
    expect(escapeHtml(null)).toBe('');
  });

  it('computes skip and page meta', () => {
    expect(toSkip({ page: 3, limit: 20 })).toBe(40);
    expect(buildPageMeta({ page: 1, limit: 20, total: 45 })).toEqual({
      page: 1,
      limit: 20,
      total: 45,
      totalPages: 3,
      hasNextPage: true,
    });
    expect(buildPageMeta({ page: 1, limit: 20, total: 0 }).totalPages).toBe(1);
  });
});
