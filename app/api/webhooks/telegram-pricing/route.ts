import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  createDraftFromSupplierSheet,
  getAuthorizedTelegramChatIds,
  recordTelegramIngestionLog,
} from '../../../../src/db/chapter11-queries.ts';
import { parseSupplierTextOrCsvLines } from '../../../../lib/pricing/currency-pricing-engine.ts';
import { parseXlsxBufferToSupplierRows } from '../../../../lib/pricing/xlsx-and-api-server.ts';
import { sanitizePublicErrorMessage } from '../../../../lib/security/bff-actor.ts';
import { extractTrustedClientIp } from '../../../../lib/security/request-guards.ts';

const MAX_TELEGRAM_FILE_BYTES = 1024 * 1024;

interface TelegramWebhookUpdate {
  message?: {
    chat?: { id?: number | string };
    from?: { first_name?: string; last_name?: string; username?: string };
    text?: string;
    caption?: string;
    document?: {
      file_id?: string;
      file_name?: string;
      file_size?: number;
    };
  };
}

function timingSafeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function downloadTelegramDocumentBuffer(fileId: string): Promise<Buffer> {
  const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  if (!botToken) {
    throw new Error(
      'متغیر TELEGRAM_BOT_TOKEN در محیط سرور تنظیم نشده است؛ دانلود فایل از سرور تلگرام امکان‌پذیر نیست.'
    );
  }

  // فقط دامنه رسمی api.telegram.org مجاز است و ریدایرکت مسدود می‌شود (جلوگیری از SSRF)
  const getFileUrl = `https://api.telegram.org/bot${encodeURIComponent(
    botToken
  )}/getFile?file_id=${encodeURIComponent(fileId)}`;

  const metaRes = await fetch(getFileUrl, {
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  if (!metaRes.ok) {
    throw new Error('دریافت مسیر فایل از API رسمی تلگرام ناموفق بود.');
  }

  const metaJson = (await metaRes.json()) as {
    ok?: boolean;
    result?: { file_path?: string; file_size?: number };
  };

  const filePath = metaJson.result?.file_path;
  if (
    !metaJson.ok ||
    !filePath ||
    filePath.includes('..') ||
    filePath.includes('://') ||
    filePath.startsWith('//')
  ) {
    throw new Error('مسیر فایل دریافت‌شده از تلگرام معتبر نیست.');
  }
  if ((metaJson.result?.file_size ?? 0) > MAX_TELEGRAM_FILE_BYTES) {
    throw new Error('حجم فایل ارسالی در تلگرام بیش از سقف امنیتی ۱ مگابایت است.');
  }

  const downloadUrl = `https://api.telegram.org/file/bot${encodeURIComponent(
    botToken
  )}/${filePath.replace(/^\/+/, '')}`;

  const fileRes = await fetch(downloadUrl, {
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  if (!fileRes.ok) {
    throw new Error('دانلود محتوای فایل لیست قیمت از سرور تلگرام ناموفق بود.');
  }
  const ab = await fileRes.arrayBuffer();
  if (ab.byteLength > MAX_TELEGRAM_FILE_BYTES) {
    throw new Error('حجم باینری فایل دانلودشده از سقف امنیتی ۱ مگابایت فراتر رفت.');
  }
  return Buffer.from(ab);
}

/**
 * وب‌هوک رسمی ربات تلگرام تامین‌کنندگان (فصل ۱۱)
 * - شکست بسته (Fail-Closed 503) در صورت تعریف‌نشدن TELEGRAM_WEBHOOK_SECRET
 * - بررسی امضای امنیتی X-Telegram-Bot-Api-Secret-Token با timingSafeEqual
 * - بررسی شناسه چت در فهرست سفید allowedTelegramChatIdsJson
 * - تبدیل خودکار فایل CSV/XLSX یا پیام SKU=PRICE به پیش‌نویس نیازمند تایید مدیر
 */
export async function POST(req: NextRequest) {
  const configuredSecret = (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim();
  if (!configuredSecret) {
    return NextResponse.json(
      {
        ok: false,
        errorFa:
          'کلید امنیتی وب‌هوک تلگرام (TELEGRAM_WEBHOOK_SECRET) در تنظیمات سرور تعریف نشده است.',
      },
      { status: 503 }
    );
  }

  const incomingSecret = (
    req.headers.get('x-telegram-bot-api-secret-token') || ''
  ).trim();

  if (!incomingSecret || !timingSafeCompare(incomingSecret, configuredSecret)) {
    return NextResponse.json(
      {
        ok: false,
        errorFa: 'توکن امنیتی وب‌هوک تلگرام نامعتبر است.',
      },
      { status: 401 }
    );
  }

  try {
    const update = (await req.json()) as TelegramWebhookUpdate;
    const message = update.message;
    if (!message || !message.chat?.id) {
      return NextResponse.json(
        { ok: false, errorFa: 'ساختار پیام وب‌هوک تلگرام معتبر نیست.' },
        { status: 400 }
      );
    }

    const chatId = String(message.chat.id).trim();
    const senderNameFa =
      [message.from?.first_name, message.from?.last_name]
        .filter(Boolean)
        .join(' ')
        .trim() ||
      message.from?.username ||
      `Telegram-${chatId}`;

    const allowedIds = await getAuthorizedTelegramChatIds();
    if (!allowedIds.includes(chatId)) {
      await recordTelegramIngestionLog({
        telegramChatId: chatId,
        senderNameFa,
        payloadKind: message.document ? 'CSV_DOCUMENT' : 'TEXT_LIST',
        fileName: message.document?.file_name || null,
        rawLinesCount: 0,
        matchedCount: 0,
        unmatchedCount: 0,
        status: 'REJECTED_UNAUTHORIZED',
        summaryFa: `پیام وب‌هوک از چت غیرمجاز (${chatId}) رد شد.`,
      });

      return NextResponse.json(
        {
          ok: false,
          errorFa: 'شناسه چت تلگرام در فهرست سفید مجاز قرار ندارد.',
        },
        { status: 403 }
      );
    }

    const ipAddress = extractTrustedClientIp(req);

    let rows;
    let payloadKind: 'CSV_DOCUMENT' | 'XLSX_DOCUMENT' | 'TEXT_LIST' = 'TEXT_LIST';
    let fileName: string | null = null;

    if (message.document?.file_id) {
      fileName = message.document.file_name || 'telegram-sheet.csv';
      const lower = fileName.toLowerCase();
      const buffer = await downloadTelegramDocumentBuffer(message.document.file_id);
      if (lower.endsWith('.xlsx')) {
        payloadKind = 'XLSX_DOCUMENT';
        rows = parseXlsxBufferToSupplierRows(buffer).rows;
      } else {
        payloadKind = 'CSV_DOCUMENT';
        rows = parseSupplierTextOrCsvLines(buffer.toString('utf8')).rows;
      }
    } else {
      const textBody = message.text || message.caption || '';
      rows = parseSupplierTextOrCsvLines(textBody).rows;
    }

    const result = await createDraftFromSupplierSheet({
      sourceType: 'TELEGRAM_BOT',
      titleFa: `وب‌هوک تلگرام — ${senderNameFa}`,
      sourceDetailFa: fileName
        ? `فایل ${fileName} از چت مجاز ${chatId}`
        : `پیام متنی از چت مجاز ${chatId}`,
      rows,
      telegramMeta: {
        telegramChatId: chatId,
        senderNameFa,
        payloadKind,
        fileName,
      },
      actorUid: 'TELEGRAM_WEBHOOK',
      ipAddress,
      bypassRbacForWebhook: true,
    });

    return NextResponse.json({
      ok: true,
      draftCode: result.draftCode,
      matchedCount: result.matchedCount,
      floorViolationCount: result.floorViolationCount,
      messageFa: result.messageFa,
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        errorFa: sanitizePublicErrorMessage(
          error,
          'خطا در پردازش وب‌هوک ربات قیمت‌گذاری تلگرام.'
        ),
      },
      { status: 400 }
    );
  }
}
