import dns from 'node:dns/promises';
import type { LookupAddress } from 'node:dns';
import https from 'node:https';
import net from 'node:net';

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b, c] = parts;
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

function tryExtractMappedIpv4FromIpv6(clean: string): string | null {
  const mappedPrefix = '::ffff:';
  if (!clean.startsWith(mappedPrefix)) return null;
  const tail = clean.slice(mappedPrefix.length);
  if (net.isIP(tail) === 4) return tail;

  const hexPair = tail.split(':');
  if (hexPair.length === 2 && /^[0-9a-f]{1,4}$/.test(hexPair[0]) && /^[0-9a-f]{1,4}$/.test(hexPair[1])) {
    const hi = parseInt(hexPair[0], 16);
    const lo = parseInt(hexPair[1], 16);
    return `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
  }
  return null;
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
    const mappedIpv4 = tryExtractMappedIpv4FromIpv6(clean);
    if (mappedIpv4) {
      return isPrivateOrReservedIpv4(mappedIpv4);
    }
    // Check expanded leading hex group for reserved IPv6 prefixes
    if (
      clean.startsWith('fc') ||
      clean.startsWith('fd') ||
      clean.startsWith('fe8') ||
      clean.startsWith('fe9') ||
      clean.startsWith('fea') ||
      clean.startsWith('feb') ||
      clean.startsWith('fec') ||
      clean.startsWith('fed') ||
      clean.startsWith('fee') ||
      clean.startsWith('fef') ||
      clean.startsWith('ff') ||
      clean.startsWith('64:ff9b:') ||
      clean.startsWith('2002:') ||
      clean.startsWith('2001:db8:') ||
      clean.startsWith('0:')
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
  // Reject obfuscated numeric/hex single-label IPv4 literals (e.g. 2130706433, 0x7f000001)
  if (/^(0x[0-9a-f]+|\d+)$/i.test(host)) {
    return true;
  }
  return false;
}

async function resolveAndValidatePublicAddresses(
  host: string
): Promise<Array<{ address: string; family: number }>> {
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
  return resolved;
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

  if (parsed.port && parsed.port !== '443') {
    throw new Error('پورت غیرمتعارف برای ارتباط خارجی مسدود شد (حفاظت SSRF).');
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

  try {
    await resolveAndValidatePublicAddresses(host);
  } catch (err) {
    if (err instanceof Error && err.message.includes('مسدود')) {
      throw err;
    }
    // شکست بسته (Fail-Closed): خطای DNS هرگز نباید بررسی SSRF را دور بزند
    throw new Error('امکان راستی‌آزمایی DNS دامنه خارجی وجود ندارد.');
  }

  return parsed;
}

/**
 * درخواست HTTPS امن با پین کردن آدرس IP تاییدشده (جلوگیری از DNS Rebinding TOCTOU)،
 * مسدودسازی ریدایرکت و محدودیت سخت‌گیرانه حجم بدنه پاسخ.
 */
export async function safeHttpsGetText(
  rawUrl: string,
  options: {
    allowedHosts?: ReadonlySet<string>;
    headers?: Record<string, string>;
    timeoutMs?: number;
    maxBytes?: number;
  } = {}
): Promise<{ statusCode: number; body: string }> {
  const parsed = await assertSafePublicHttpsUrl(rawUrl, options.allowedHosts);
  const host = parsed.hostname.toLowerCase();
  const addresses = await resolveAndValidatePublicAddresses(host);
  const pinned = addresses[0];
  const timeoutMs = options.timeoutMs ?? 5000;
  const maxBytes = options.maxBytes ?? 2 * 1024 * 1024;

  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: host,
        port: 443,
        path: `${parsed.pathname}${parsed.search}`,
        method: 'GET',
        servername: host,
        headers: {
          Host: host,
          ...(options.headers || {}),
        },
        timeout: timeoutMs,
        lookup: (_hostname, opts, cb) => {
          const callback = cb as (
            err: NodeJS.ErrnoException | null,
            addressOrAddresses: string | LookupAddress[],
            family?: number
          ) => void;
          if (opts && opts.all) {
            callback(null, [{ address: pinned.address, family: pinned.family }]);
          } else {
            callback(null, pinned.address, pinned.family);
          }
        },
      },
      (res) => {
        const statusCode = res.statusCode ?? 0;
        if (statusCode >= 300 && statusCode < 400) {
          res.resume();
          reject(new Error('ریدایرکت در درخواست‌های خارجی مسدود شده است (حفاظت SSRF).'));
          return;
        }
        const declaredLen = Number(res.headers['content-length'] || '0');
        if (Number.isFinite(declaredLen) && declaredLen > maxBytes) {
          res.resume();
          reject(new Error('حجم پاسخ سرور خارجی بیش از سقف مجاز امنیتی است.'));
          return;
        }

        const chunks: Buffer[] = [];
        let total = 0;
        res.on('data', (chunk: Buffer) => {
          total += chunk.byteLength;
          if (total > maxBytes) {
            req.destroy(new Error('حجم پاسخ سرور خارجی بیش از سقف مجاز امنیتی است.'));
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => {
          resolve({
            statusCode,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
        res.on('error', reject);
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('زمان انتظار ارتباط با سرویس خارجی به پایان رسید.'));
    });
    req.on('error', reject);
    req.end();
  });
}
