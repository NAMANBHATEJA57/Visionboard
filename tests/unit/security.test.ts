import { describe, expect, it } from 'vitest';
import { validateRasterImageBuffer } from '../../server/security/magicBytes.js';
import {
  assertSafeRemoteUrl,
  isPrivateOrReservedIp,
  UnsafeUrlError,
  validateExternalUrlSyntax,
} from '../../server/security/ssrf.js';

describe('SSRF protection', () => {
  it('blocks private, loopback, metadata, and reserved IPs', () => {
    const blocked = [
      '127.0.0.1',
      '127.0.1.9',
      '10.0.0.1',
      '10.255.255.254',
      '172.16.0.1',
      '172.31.255.255',
      '192.168.1.1',
      '169.254.169.254',
      '100.64.0.1',
      '0.0.0.0',
      '224.0.0.1',
      '::1',
      '::',
      '::ffff:127.0.0.1',
      '::ffff:169.254.169.254',
      'fc00::1',
      'fd12:3456::1',
      'fe80::1',
    ];
    for (const ip of blocked) {
      expect(isPrivateOrReservedIp(ip), `Expected ${ip} to be blocked`).toBe(true);
    }

    const allowed = ['8.8.8.8', '1.1.1.1', '93.184.216.34', '2606:2800:220:1:248:1893:25c8:1946'];
    for (const ip of allowed) {
      expect(isPrivateOrReservedIp(ip), `Expected ${ip} to be allowed`).toBe(false);
    }
  });

  it('rejects unsafe URL schemes, localhost, and embedded credentials', () => {
    expect(() => validateExternalUrlSyntax('not-a-url')).toThrow(UnsafeUrlError);
    expect(() => validateExternalUrlSyntax('file:///etc/passwd')).toThrow(UnsafeUrlError);
    expect(() => validateExternalUrlSyntax('javascript:alert(1)')).toThrow(UnsafeUrlError);
    expect(() => validateExternalUrlSyntax('http://localhost:3001/api/health')).toThrow(UnsafeUrlError);
    expect(() => validateExternalUrlSyntax('http://127.0.0.1/img.png')).toThrow(UnsafeUrlError);
    expect(() => validateExternalUrlSyntax('https://user:pass@example.com/a.png')).toThrow(UnsafeUrlError);
  });

  it('blocks DNS hostnames that resolve to private IPs', async () => {
    await expect(
      assertSafeRemoteUrl('https://evil.example/a.png', async () => [{ address: '10.0.0.5' }]),
    ).rejects.toThrow(UnsafeUrlError);

    const safe = await assertSafeRemoteUrl('https://public.example/a.png', async () => [
      { address: '93.184.216.34' },
    ]);
    expect(safe.hostname).toBe('public.example');
  });
});

describe('Magic-byte upload validation', () => {
  // Minimal valid 1x1 PNG buffer
  const PNG_1X1 = Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
    'hex',
  );

  it('accepts valid raster PNG bytes', async () => {
    const detected = await validateRasterImageBuffer(PNG_1X1);
    expect(detected).toEqual({ mime: 'image/png', ext: 'png' });
  });

  it('rejects SVG, HTML, and plain text disguised as images', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    const html = Buffer.from('<!doctype html><html><body>hi</body></html>');
    const tiny = Buffer.from('hello');
    expect(await validateRasterImageBuffer(svg)).toBeNull();
    expect(await validateRasterImageBuffer(html)).toBeNull();
    expect(await validateRasterImageBuffer(tiny)).toBeNull();
  });
});
