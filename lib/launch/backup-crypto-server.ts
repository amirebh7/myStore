import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';

declare global {
  var _fgBackupMasterKey: Buffer | undefined;
  var _fgBackupTicketSecret: string | undefined;
  var _fgConsumedBackupNonces: Map<string, number> | undefined;
}

const AES_ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const SAFE_BACKUP_FILENAME_RE = /^[A-Za-z0-9._-]+\.fgbak\.enc$/;
const MAX_NONCE_CACHE = 5_000;

function getConsumedNonceMap(): Map<string, number> {
  if (!global._fgConsumedBackupNonces) {
    global._fgConsumedBackupNonces = new Map();
  }
  return global._fgConsumedBackupNonces;
}

function getBackupEncryptionKey(): Buffer {
  const configured = process.env.BACKUP_ENCRYPTION_KEY?.trim();
  if (configured && configured.length >= 16) {
    const derived = crypto.hkdfSync(
      'sha256',
      Buffer.from(configured, 'utf-8'),
      Buffer.from('foolad-gholleh-backup-key-salt-v1', 'utf-8'),
      Buffer.from('aes-256-gcm-encryption-key', 'utf-8'),
      32
    );
    return Buffer.from(derived);
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'تنظیم متغیر BACKUP_ENCRYPTION_KEY (حداقل ۱۶ کاراکتر) در محیط production الزامی است.'
    );
  }
  if (!global._fgBackupMasterKey) {
    global._fgBackupMasterKey = crypto.randomBytes(32);
  }
  return global._fgBackupMasterKey;
}

function getBackupTicketSigningSecret(): string {
  const dedicated = process.env.BACKUP_TICKET_SECRET?.trim();
  if (dedicated && dedicated.length >= 16) {
    return dedicated;
  }
  const baseSecret =
    process.env.BACKUP_ENCRYPTION_KEY?.trim() ||
    process.env.BFF_SESSION_SECRET?.trim();
  if (baseSecret && baseSecret.length >= 16) {
    const derived = crypto.hkdfSync(
      'sha256',
      Buffer.from(baseSecret, 'utf-8'),
      Buffer.from('foolad-gholleh-backup-ticket-salt-v1', 'utf-8'),
      Buffer.from('hmac-sha256-ticket-key', 'utf-8'),
      32
    );
    return Buffer.from(derived).toString('hex');
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'تنظیم BACKUP_TICKET_SECRET یا BACKUP_ENCRYPTION_KEY در محیط production الزامی است.'
    );
  }
  if (!global._fgBackupTicketSecret) {
    global._fgBackupTicketSecret = crypto.randomBytes(32).toString('hex');
  }
  return global._fgBackupTicketSecret;
}

export function getConfinedBackupBaseDir(): string {
  const configured = process.env.BACKUP_STORAGE_PATH?.trim();
  if (configured) {
    return path.resolve(configured);
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('تنظیم BACKUP_STORAGE_PATH برای نگهداری امن فایل‌های بکاپ الزامی است.');
  }
  return path.resolve(process.cwd(), '.local-backups');
}

/**
 * قرنطینه کامل مسیر فایل بکاپ برای جلوگیری قطعی از Path Traversal
 */
export function resolveConfinedBackupFilePath(relativeFileName: string): string {
  const cleanName = relativeFileName.trim();
  if (
    !SAFE_BACKUP_FILENAME_RE.test(cleanName) ||
    cleanName.includes('..') ||
    cleanName.includes('/') ||
    cleanName.includes('\\')
  ) {
    throw new Error('نام فایل بکاپ نامعتبر یا خارج از الگوی مجاز است.');
  }

  const baseDir = getConfinedBackupBaseDir();
  const resolvedPath = path.resolve(baseDir, cleanName);

  if (!resolvedPath.startsWith(baseDir + path.sep)) {
    throw new Error('دسترسی به مسیر خارج از دایرکتوری قرنطینه‌شده بکاپ مسدود شد.');
  }

  return resolvedPath;
}

export interface EncryptedBackupArtifact {
  relativeFileName: string;
  encryptionAlgorithm: 'AES-256-GCM';
  ivHex: string;
  authTagHex: string;
  sha256Checksum: string;
  sizeBytes: number;
  envelopeBuffer: Buffer;
}

/**
 * رمزنگاری اتمیک فایل بکاپ با AES-256-GCM + AAD + مشتق‌سازی HKDF + SHA-256 و ذخیره در دایرکتوری خصوصی
 */
export async function encryptAndStoreBackupPayload(params: {
  backupCode: string;
  payloadObject: Record<string, unknown>;
}): Promise<EncryptedBackupArtifact> {
  const safeCode = params.backupCode.replace(/[^A-Za-z0-9_-]/g, '');
  if (!safeCode) {
    throw new Error('کد نسخه پشتیبان نامعتبر است.');
  }

  const key = getBackupEncryptionKey();
  const iv = crypto.randomBytes(IV_BYTES);
  const plaintext = Buffer.from(JSON.stringify(params.payloadObject, null, 2), 'utf-8');

  const cipher = crypto.createCipheriv(AES_ALGORITHM, key, iv);
  cipher.setAAD(Buffer.from(safeCode, 'utf-8'));
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const envelope = {
    format: 'FOOLAD_GHOLLEH_ENCRYPTED_BACKUP_V2',
    backupCode: safeCode,
    algorithm: AES_ALGORITHM.toUpperCase(),
    createdAt: new Date().toISOString(),
    ivHex: iv.toString('hex'),
    authTagHex: authTag.toString('hex'),
    ciphertextBase64: ciphertext.toString('base64'),
  };

  const envelopeBuffer = Buffer.from(JSON.stringify(envelope), 'utf-8');
  const sha256Checksum = crypto
    .createHash('sha256')
    .update(envelopeBuffer)
    .digest('hex');

  const relativeFileName = `${safeCode}.fgbak.enc`;
  const baseDir = getConfinedBackupBaseDir();
  await fs.mkdir(baseDir, { recursive: true, mode: 0o700 });
  const targetPath = resolveConfinedBackupFilePath(relativeFileName);
  await fs.writeFile(targetPath, envelopeBuffer, { mode: 0o600 });

  return {
    relativeFileName,
    encryptionAlgorithm: 'AES-256-GCM',
    ivHex: iv.toString('hex'),
    authTagHex: authTag.toString('hex'),
    sha256Checksum,
    sizeBytes: envelopeBuffer.byteLength,
    envelopeBuffer,
  };
}

/**
 * خواندن و راستی‌آزمایی فایل رمزنگاری‌شده بکاپ از دیسک (بررسی SHA-256 + احراز اصالت GCM Auth Tag + AAD)
 */
export async function readAndVerifyEncryptedBackupFile(params: {
  relativeFileName: string;
  expectedSha256: string;
  expectedIvHex: string;
  expectedAuthTagHex: string;
}): Promise<{
  ok: boolean;
  buffer: Buffer;
  actualSha256: string;
  authTagVerified: boolean;
  decryptedSummaryBytes: number;
}> {
  const targetPath = resolveConfinedBackupFilePath(params.relativeFileName);
  const buffer = await fs.readFile(targetPath);

  const actualSha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const expectedBuf = Buffer.from(params.expectedSha256, 'utf-8');
  const actualBuf = Buffer.from(actualSha256, 'utf-8');
  const checksumMatched =
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf);

  if (!checksumMatched) {
    return {
      ok: false,
      buffer,
      actualSha256,
      authTagVerified: false,
      decryptedSummaryBytes: 0,
    };
  }

  let authTagVerified = false;
  let decryptedSummaryBytes = 0;

  try {
    const parsed = JSON.parse(buffer.toString('utf-8')) as {
      format?: string;
      backupCode?: string;
      ivHex?: string;
      authTagHex?: string;
      ciphertextBase64?: string;
    };

    if (
      parsed.ivHex === params.expectedIvHex &&
      parsed.authTagHex === params.expectedAuthTagHex &&
      typeof parsed.ciphertextBase64 === 'string'
    ) {
      const key = getBackupEncryptionKey();
      const iv = Buffer.from(parsed.ivHex, 'hex');
      const authTag = Buffer.from(parsed.authTagHex, 'hex');
      const ciphertext = Buffer.from(parsed.ciphertextBase64, 'base64');

      const decipher = crypto.createDecipheriv(AES_ALGORITHM, key, iv);
      if (parsed.format === 'FOOLAD_GHOLLEH_ENCRYPTED_BACKUP_V2' && parsed.backupCode) {
        decipher.setAAD(Buffer.from(parsed.backupCode, 'utf-8'));
      }
      decipher.setAuthTag(authTag);
      const decrypted = Buffer.concat([
        decipher.update(ciphertext),
        decipher.final(),
      ]);
      authTagVerified = true;
      decryptedSummaryBytes = decrypted.byteLength;
    }
  } catch {
    authTagVerified = false;
  }

  return {
    ok: checksumMatched && authTagVerified,
    buffer,
    actualSha256,
    authTagVerified,
    decryptedSummaryBytes,
  };
}

/**
 * صدور و بررسی بلیت یک‌بارمصرف کوتاه‌مدت دانلود بکاپ با امضای HMAC-SHA256 (مختص Super Admin)
 */
export function signBackupDownloadTicket(params: {
  backupId: number;
  actorUid: string;
  ttlSeconds?: number;
}): { ticket: string; expiresAtIso: string } {
  const ttl = Math.min(Math.max(params.ttlSeconds ?? 90, 15), 300);
  const expMs = Date.now() + ttl * 1000;
  const payload = Buffer.from(
    JSON.stringify({
      bid: params.backupId,
      uid: params.actorUid,
      role: 'SUPER_ADMIN',
      exp: expMs,
      nonce: crypto.randomBytes(12).toString('hex'),
    }),
    'utf-8'
  ).toString('base64url');

  const sig = crypto
    .createHmac('sha256', getBackupTicketSigningSecret())
    .update(payload)
    .digest('base64url');

  return {
    ticket: `${payload}.${sig}`,
    expiresAtIso: new Date(expMs).toISOString(),
  };
}

export function verifyBackupDownloadTicket(
  rawTicket: string | null | undefined,
  expectedBackupId: number
): { valid: boolean; actorUid?: string; reasonFa?: string } {
  if (!rawTicket || !rawTicket.includes('.')) {
    return { valid: false, reasonFa: 'توکن امنیتی دانلود بکاپ ارسال نشده است.' };
  }

  const parts = rawTicket.split('.');
  if (parts.length !== 2) {
    return { valid: false, reasonFa: 'ساختار توکن امنیتی دانلود نامعتبر است.' };
  }

  const [payload, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getBackupTicketSigningSecret())
    .update(payload)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf-8');
  const b = Buffer.from(expectedSig, 'utf-8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reasonFa: 'امضای دیجیتال توکن دانلود بکاپ نامعتبر است.' };
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf-8')
    ) as {
      bid?: number;
      uid?: string;
      role?: string;
      exp?: number;
      nonce?: string;
    };

    if (decoded.role !== 'SUPER_ADMIN' || !decoded.uid || !decoded.nonce) {
      return { valid: false, reasonFa: 'این توکن فاقد سطح دسترسی مدیرکل (Super Admin) است.' };
    }
    if (decoded.bid !== expectedBackupId) {
      return { valid: false, reasonFa: 'توکن دانلود متعلق به این شناسه بکاپ نیست.' };
    }
    const now = Date.now();
    if (typeof decoded.exp !== 'number' || decoded.exp < now) {
      return { valid: false, reasonFa: 'مهلت اعتبار لینک دانلود بکاپ به پایان رسیده است؛ مجدداً اقدام کنید.' };
    }

    const nonces = getConsumedNonceMap();
    if (nonces.size > MAX_NONCE_CACHE) {
      for (const [k, exp] of nonces.entries()) {
        if (exp < now) nonces.delete(k);
      }
    }
    if (nonces.has(decoded.nonce)) {
      return { valid: false, reasonFa: 'این لینک دانلود یک‌بارمصرف قبلاً استفاده شده است.' };
    }
    nonces.set(decoded.nonce, decoded.exp);

    return { valid: true, actorUid: decoded.uid };
  } catch {
    return { valid: false, reasonFa: 'خوانش محتوای توکن دانلود ناموفق بود.' };
  }
}
