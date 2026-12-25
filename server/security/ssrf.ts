import dns from 'node:dns/promises';
import net from 'node:net';

export class UnsafeUrlError extends Error {
  constructor(
    public readonly code: 'INVALID_URL' | 'BLOCKED_HOST',
    message: string,
  ) {
    super(message);
  }
}

export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase();

  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  if (ip.startsWith('::ffff:')) {
    const v4Part = ip.slice('::ffff:'.length);
    if (net.isIPv4(v4Part)) return isPrivateOrReservedIp(v4Part);
  }

  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // RFC1918
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a === 127) return true; // loopback
    if (a === 169 && b === 254) return true; // link-local + cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
    if (a === 192 && b === 0) return true; // IETF protocol / TEST-NET-1
    if (a === 192 && b === 168) return true; // RFC1918
    if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
    if (a >= 224) return true; // multicast & reserved
    return false;
  }

  if (net.isIPv6(ip)) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // unique local fc00::/7
    if (ip.startsWith('fe8') || ip.startsWith('fe9') || ip.startsWith('fea') || ip.startsWith('feb')) {
      return true; // link-local fe80::/10
    }
    if (ip.startsWith('ff')) return true; // multicast
    if (ip.startsWith('2001:db8:')) return true; // documentation
    return false;
  }

  return true;
}

export function validateExternalUrlSyntax(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new UnsafeUrlError(
      'INVALID_URL',
      'That does not look like a valid image link. Include https:// at the start.',
    );
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new UnsafeUrlError(
      'INVALID_URL',
      'Only http:// and https:// image links are supported.',
    );
  }

  if (parsed.username || parsed.password) {
    throw new UnsafeUrlError(
      'INVALID_URL',
      'Links containing embedded usernames or passwords cannot be loaded.',
    );
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new UnsafeUrlError(
      'BLOCKED_HOST',
      'For security, local or private-network image links cannot be loaded.',
    );
  }

  if (net.isIP(host) && isPrivateOrReservedIp(host)) {
    throw new UnsafeUrlError(
      'BLOCKED_HOST',
      'For security, private or reserved IP addresses cannot be loaded.',
    );
  }

  return parsed;
}

export async function assertSafeRemoteUrl(
  rawUrl: string,
  lookupFn: (hostname: string) => Promise<Array<{ address: string }>> = async (hostname) =>
    dns.lookup(hostname, { all: true }),
): Promise<URL> {
  const parsed = validateExternalUrlSyntax(rawUrl);
  const host = parsed.hostname.replace(/^\[|\]$/g, '');

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new UnsafeUrlError(
        'BLOCKED_HOST',
        'For security, private or reserved IP addresses cannot be loaded.',
      );
    }
    return parsed;
  }

  const records = await lookupFn(host);
  if (!records.length) {
    throw new UnsafeUrlError('INVALID_URL', 'We could not find that domain. Double-check the URL.');
  }

  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new UnsafeUrlError(
        'BLOCKED_HOST',
        'For security, this link resolves to a private or blocked address.',
      );
    }
  }

  return parsed;
}
