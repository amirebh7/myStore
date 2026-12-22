import dns from 'node:dns/promises';
import type { LookupAddress } from 'node:dns';
import https from 'node:https';
import {
  isBlockedHostnameLiteral,
  isPrivateOrReservedIp,
} from './ip-rules.ts';

export { isBlockedHostnameLiteral, isPrivateOrReservedIp };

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
