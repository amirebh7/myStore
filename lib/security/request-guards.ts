import net from 'node:net';
import { NextRequest } from 'next/server';

interface RateLimitBucketEntry {
  timestamps: number[];
}

declare global {
  var _fgRateLimitBuckets: Map<string, RateLimitBucketEntry> | undefined;
}

const MAX_RATE_LIMIT_KEYS = 10_000;

function getRateLimitMap(): Map<string, RateLimitBucketEntry> {
  if (!global._fgRateLimitBuckets) {
    global._fgRateLimitBuckets = new Map();
  }
  return global._fgRateLimitBuckets;
}

/**
 * استخراج امن IP کلاینت بدون اعتماد کورکورانه به اولین مقدار قابل‌جعل X-Forwarded-For.
 * پشت یک پروکسی معکوس معتمد (مثل Cloud Run / Nginx / Railway)، آخرین IP اضافه‌شده توسط پروکسی
 * (بر اساس TRUSTED_PROXY_HOPS، پیش‌فرض ۱) معتبر است.
 */
export function extractTrustedClientIp(req: NextRequest): string {
  const realIp = req.headers.get('x-real-ip')?.trim();
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const parts = forwarded
      .split(',')
      .map((s) => s.trim())
      .filter((s) => net.isIP(s) !== 0);
    if (parts.length > 0) {
      const envHops = Number.parseInt(process.env.TRUSTED_PROXY_HOPS || '1', 10);
      const trustedHops =
        Number.isFinite(envHops) && envHops >= 1 ? Math.min(envHops, parts.length) : 1;
      return parts[parts.length - trustedHops] || parts[parts.length - 1];
    }
  }
  if (realIp && net.isIP(realIp) !== 0) {
    return realIp;
  }
  return '127.0.0.1';
}

/**
 * بررسی چندلایه CSRF برای درخواست‌های تغییردهنده در لایه BFF و احراز هویت:
 * ۱. الزام هدر سفارشی X-Requested-With: BFF-Client
 * ۲. رد کردن درخواست‌های cross-site از طریق Sec-Fetch-Site
 * ۳. تطابق هدر Origin (در صورت وجود) با Host / X-Forwarded-Host درخواست
 */
export function verifyBffCsrfHeaders(
  req: NextRequest,
  options: { requireCustomHeader?: boolean } = {}
): { ok: boolean; reasonFa?: string } {
  const requireCustomHeader = options.requireCustomHeader ?? true;
  if (requireCustomHeader && req.headers.get('x-requested-with') !== 'BFF-Client') {
    return {
      ok: false,
      reasonFa: 'درخواست نامعتبر: هدر امنیتی X-Requested-With لایه BFF ارسال نشده است.',
    };
  }

  const secFetchSite = req.headers.get('sec-fetch-site')?.trim().toLowerCase();
  if (secFetchSite === 'cross-site') {
    return {
      ok: false,
      reasonFa: 'درخواست Cross-Site مسدود شد (حفاظت CSRF).',
    };
  }

  const origin = req.headers.get('origin')?.trim();
  if (origin) {
    let originHost = '';
    try {
      originHost = new URL(origin).host.toLowerCase();
    } catch {
      return {
        ok: false,
        reasonFa: 'هدر Origin نامعتبر است.',
      };
    }

    const expectedHost = (
      req.headers.get('x-forwarded-host')?.split(',')[0]?.trim() ||
      req.headers.get('host')?.trim() ||
      req.nextUrl.host
    ).toLowerCase();

    if (!expectedHost || originHost !== expectedHost) {
      return {
        ok: false,
        reasonFa: 'عدم تطابق Origin با میزبان مجاز درخواست (حفاظت CSRF).',
      };
    }
  }

  return { ok: true };
}

/**
 * محدودکننده نرخ پنجره لغزان (In-Memory Bounded Sliding Window).
 * در استقرار چندنمونه‌ای (Multi-Replica) باید در کنار محدودکننده لبه/Redis استفاده شود.
 */
export function consumeRateLimit(params: {
  bucket: string;
  key: string;
  limit: number;
  windowMs: number;
}): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const map = getRateLimitMap();
  const mapKey = `${params.bucket}:${params.key}`;

  if (map.size > MAX_RATE_LIMIT_KEYS) {
    for (const [k, entry] of map.entries()) {
      const alive = entry.timestamps.filter((t) => now - t < params.windowMs);
      if (alive.length === 0) {
        map.delete(k);
      } else {
        entry.timestamps = alive;
      }
    }
    if (map.size > MAX_RATE_LIMIT_KEYS) {
      const oldestKey = map.keys().next().value;
      if (oldestKey) map.delete(oldestKey);
    }
  }

  const existing = map.get(mapKey);
  const cutoff = now - params.windowMs;
  const fresh = existing ? existing.timestamps.filter((t) => t > cutoff) : [];

  if (fresh.length >= params.limit) {
    const oldestInWindow = fresh[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldestInWindow + params.windowMs - now) / 1000)
    );
    map.set(mapKey, { timestamps: fresh });
    return { allowed: false, retryAfterSeconds };
  }

  fresh.push(now);
  map.set(mapKey, { timestamps: fresh });
  return { allowed: true, retryAfterSeconds: 0 };
}

/**
 * خواندن جریانی بدنه پاسخ HTTP با سقف حجم سخت‌گیرانه جهت جلوگیری از OOM/DoS
 */
export async function readResponseTextWithLimit(
  response: Response,
  maxBytes: number
): Promise<string> {
  const contentLength = Number(response.headers.get('content-length') || '0');
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new Error('حجم پاسخ سرور خارجی بیش از سقف مجاز امنیتی است.');
  }
  if (!response.body) {
    const fallbackText = await response.text();
    if (Buffer.byteLength(fallbackText, 'utf8') > maxBytes) {
      throw new Error('حجم پاسخ سرور خارجی بیش از سقف مجاز امنیتی است.');
    }
    return fallbackText;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new Error('حجم پاسخ سرور خارجی بیش از سقف مجاز امنیتی است.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
}
