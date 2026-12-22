/**
 * قواعد خالص (بدون وابستگی به ماژول‌های node:*) برای تشخیص آدرس‌های IP خصوصی، محلی، رزروشده و متادیتای ابری.
 * قابل استفاده هم در لایه سرور (SSRF Guard) و هم در اعتبارسنجی‌های سمت کلاینت/مشترک.
 */

function parseIpv4Octets(ip: string): [number, number, number, number] | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const nums: number[] = [];
  for (const part of parts) {
    if (!/^(?:0|[1-9]\d{0,2})$/.test(part)) return null;
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    nums.push(n);
  }
  return [nums[0], nums[1], nums[2], nums[3]];
}

function isPrivateOrReservedIpv4(ip: string): boolean {
  const octets = parseIpv4Octets(ip);
  if (!octets) return true;
  const [a, b, c] = octets;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 169 && b === 254) return true; // Link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // IETF / TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // Benchmarking
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // Multicast / reserved
  return false;
}

function parseIpv6Groups(raw: string): number[] | null {
  let working = raw;
  // Convert trailing embedded IPv4 (e.g. ::ffff:127.0.0.1) into two 16-bit hex groups
  const lastColon = working.lastIndexOf(':');
  if (lastColon !== -1 && working.includes('.')) {
    const ipv4Tail = working.slice(lastColon + 1);
    const octets = parseIpv4Octets(ipv4Tail);
    if (!octets) return null;
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    working = `${working.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const doubleColonParts = working.split('::');
  if (doubleColonParts.length > 2) return null;

  const left = doubleColonParts[0] ? doubleColonParts[0].split(':') : [];
  const right =
    doubleColonParts.length === 2 && doubleColonParts[1]
      ? doubleColonParts[1].split(':')
      : [];

  if (doubleColonParts.length === 1) {
    if (left.length !== 8) return null;
  } else if (left.length + right.length >= 8) {
    return null;
  }

  const missingZeros =
    doubleColonParts.length === 2 ? 8 - (left.length + right.length) : 0;
  const full = [...left, ...Array<string>(missingZeros).fill('0'), ...right];
  if (full.length !== 8) return null;

  const groups: number[] = [];
  for (const g of full) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
    groups.push(parseInt(g, 16));
  }
  return groups;
}

export function isIpLiteral(rawIp: string): boolean {
  const clean = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!clean) return false;
  return parseIpv4Octets(clean) !== null || parseIpv6Groups(clean) !== null;
}

export function isPrivateOrReservedIp(rawIp: string): boolean {
  const clean = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!clean) return true;

  if (parseIpv4Octets(clean) !== null) {
    return isPrivateOrReservedIpv4(clean);
  }

  const groups = parseIpv6Groups(clean);
  if (!groups) return true;

  const [g0, g1, g2, g3, g4, g5, g6, g7] = groups;
  const firstSixZero = g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0;
  const firstFiveZero = g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0;

  if (firstSixZero && g6 === 0 && (g7 === 0 || g7 === 1)) return true; // :: and ::1
  if (firstFiveZero && g5 === 0xffff) {
    // IPv4-mapped IPv6 (::ffff:0:0/96) — handles both dotted and hex forms
    const mappedIpv4 = `${(g6 >> 8) & 255}.${g6 & 255}.${(g7 >> 8) & 255}.${g7 & 255}`;
    return isPrivateOrReservedIpv4(mappedIpv4);
  }
  if (firstSixZero) return true; // Deprecated IPv4-compatible IPv6 (::/96)
  if ((g0 & 0xfe00) === 0xfc00) return true; // ULA fc00::/7
  if ((g0 & 0xffc0) === 0xfe80) return true; // Link-local fe80::/10
  if ((g0 & 0xffc0) === 0xfec0) return true; // Deprecated site-local fec0::/10
  if ((g0 & 0xff00) === 0xff00) return true; // Multicast ff00::/8
  if (g0 === 0x0064 && g1 === 0xff9b && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) {
    return true; // NAT64 64:ff9b::/96
  }
  if (g0 === 0x2002) return true; // 6to4
  if (g0 === 0x2001 && g1 === 0x0db8) return true; // Documentation
  if (g0 === 0) return true; // Unspecified/reserved leading zero group

  return false;
}

export function isBlockedHostnameLiteral(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.internal') ||
    host.endsWith('.local') ||
    host.endsWith('.arpa')
  ) {
    return true;
  }
  if (isIpLiteral(host)) {
    return isPrivateOrReservedIp(host);
  }
  // Reject obfuscated numeric/hex/octal single-label IPv4 literals (e.g. 2130706433, 0x7f000001)
  if (/^(0x[0-9a-f]+|\d+)$/i.test(host)) {
    return true;
  }
  return false;
}
