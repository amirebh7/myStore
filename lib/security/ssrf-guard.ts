import dns from 'node:dns/promises';
import net from 'node:net';

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 169 && b === 254) return true; // Link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0 && (parts[2] === 0 || parts[2] === 2)) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true; // Multicast / reserved
  return false;
}

export function isPrivateOrReservedIp(rawIp: string): boolean {
  const clean = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!clean) return true;

  const ipType = net.isIP(clean);
  if (ipType === 4) {
    return isPrivateOrReservedIpv4(clean);
  }
  if (ipType === 6) {
    if (clean === '::' || clean === '::1') return true;
    if (clean.startsWith('::ffff:')) {
      return isPrivateOrReservedIpv4(clean.slice('::ffff:'.length));
    }
    if (
      clean.startsWith('fc') ||
      clean.startsWith('fd') ||
      clean.startsWith('fe8') ||
      clean.startsWith('fe9') ||
      clean.startsWith('fea') ||
      clean.startsWith('feb')
    ) {
      return true;
    }
    return false;
  }
  return true;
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
  if (net.isIP(host) !== 0) {
    return isPrivateOrReservedIp(host);
  }
  return false;
}

export async function assertSafePublicHttpsUrl(
  rawUrl: string,
  allowedHosts?: ReadonlySet<string>
): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('آدرس سرویس خارجی نامعتبر است.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('فقط آدرس‌های امن HTTPS برای ارتباط با سرویس‌های خارجی مجاز است.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('آدرس سرویس خارجی نباید شامل نام کاربری یا رمز عبور در URL باشد.');
  }

  const host = parsed.hostname.toLowerCase();
  if (isBlockedHostnameLiteral(host)) {
    throw new Error('دسترسی به آدرس‌های شبکه داخلی یا محلی مسدود شد (حفاظت SSRF).');
  }

  if (allowedHosts && allowedHosts.size > 0) {
    const matched = Array.from(allowedHosts).some(
      (allowed) => host === allowed || host.endsWith(`.${allowed}`)
    );
    if (!matched) {
      throw new Error(`دامنه «${host}» در فهرست سفید سرویس‌های مجاز قرار ندارد.`);
    }
  }

  // بررسی DNS برای جلوگیری از DNS Rebinding به آدرس‌های داخلی
  try {
    const resolved = await dns.lookup(host, { all: true, verbatim: true });
    if (!resolved.length) {
      throw new Error('دامنه مقصد هیچ آدرس IP معتبری ندارد.');
    }
    for (const record of resolved) {
      if (isPrivateOrReservedIp(record.address)) {
        throw new Error(
          `دامنه «${host}» به آدرس خصوصی/داخلی (${record.address}) متصل می‌شود و مسدود شد.`
        );
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('مسدود')) {
      throw err;
    }
    // در صورت خطای DNS محلی، اگر نام دامنه عمومی معتبر و در فهرست سفید نباشد خطا صادر می‌شود
    if (!allowedHosts || allowedHosts.size === 0) {
      throw new Error('امکان راستی‌آزمایی DNS دامنه خارجی وجود ندارد.');
    }
  }

  return parsed;
}
