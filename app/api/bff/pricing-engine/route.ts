import { NextRequest, NextResponse } from 'next/server';
import {
  createDraftFromSupplierSheet,
  generateCurrencyRecalcDraft,
  getAuthorizedTelegramChatIds,
  getChapterElevenPricingSnapshot,
  publishOrRejectPriceDraft,
  recordTelegramIngestionLog,
  rollbackCurrencyRate,
  setManualCurrencyRate,
  syncCurrencyRatesFromApi,
  updateDraftItemProposal,
  updatePricingEngineRules,
} from '../../../../src/db/chapter11-queries.ts';
import {
  parseSupplierTextOrCsvLines,
  type CostBasisMode,
  type RoundingStrategy,
  type SupportedCurrencyCode,
} from '../../../../lib/pricing/currency-pricing-engine.ts';
import { parseXlsxBufferToSupplierRows } from '../../../../lib/pricing/xlsx-and-api-server.ts';
import {
  BffAuthenticationError,
  requireBffStaffActor,
  sanitizePublicErrorMessage,
} from '../../../../lib/security/bff-actor.ts';
import {
  extractTrustedClientIp,
  verifyBffCsrfHeaders,
} from '../../../../lib/security/request-guards.ts';

function getClientIp(req: NextRequest): string {
  return extractTrustedClientIp(req);
}

export async function GET(req: NextRequest) {
  try {
    await requireBffStaffActor(req, 'APPROVE_TELEGRAM_PRICE');
    const snapshot = await getChapterElevenPricingSnapshot();
    return NextResponse.json({ ok: true, pricing: snapshot });
  } catch (error) {
    if (error instanceof BffAuthenticationError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.statusCode }
      );
    }
    return NextResponse.json(
      {
        ok: false,
        errorFa: sanitizePublicErrorMessage(
          error,
          'خطا در دریافت داده‌های موتور قیمت‌گذاری ارزی.'
        ),
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const csrf = verifyBffCsrfHeaders(req);
  if (!csrf.ok) {
    return NextResponse.json(
      {
        ok: false,
        errorFa:
          csrf.reasonFa || 'درخواست غیرمجاز: هدر امنیتی BFF-Client برای محافظت CSRF الزامی است.',
      },
      { status: 403 }
    );
  }

  const ipAddress = getClientIp(req);

  try {
    const { actorUid } = await requireBffStaffActor(req, 'APPROVE_TELEGRAM_PRICE');
    const contentType = req.headers.get('content-type') || '';

    // ۱. آپلود واقعی فایل Excel (.xlsx) یا CSV به صورت multipart/form-data
    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('file');
      const titleFa =
        String(formData.get('titleFa') || '').trim() ||
        'آپلود مستقیم فایل لیست قیمت تامین‌کننده';

      if (!file || !(file instanceof File)) {
        return NextResponse.json(
          { ok: false, errorFa: 'هیچ فایلی برای پردازش ارسال نشده است.' },
          { status: 400 }
        );
      }

      if (file.size > 1024 * 1024) {
        return NextResponse.json(
          {
            ok: false,
            errorFa: 'حجم فایل قیمت تامین‌کننده نباید از ۱ مگابایت بیشتر باشد.',
          },
          { status: 400 }
        );
      }

      const fileName = file.name || 'supplier-sheet.csv';
      const lowerName = fileName.toLowerCase();
      const arrayBuf = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);

      let parsedRows;
      if (lowerName.endsWith('.xlsx')) {
        parsedRows = parseXlsxBufferToSupplierRows(buffer).rows;
      } else if (lowerName.endsWith('.csv') || lowerName.endsWith('.txt')) {
        parsedRows = parseSupplierTextOrCsvLines(buffer.toString('utf8')).rows;
      } else {
        return NextResponse.json(
          {
            ok: false,
            errorFa: 'فقط فایل‌های با پسوند .xlsx، .csv یا .txt پشتیبانی می‌شوند.',
          },
          { status: 400 }
        );
      }

      const result = await createDraftFromSupplierSheet({
        sourceType: 'EXCEL_CSV_UPLOAD',
        titleFa,
        sourceDetailFa: `آپلود فایل «${fileName}» (${(file.size / 1024).toFixed(1)} KB)`,
        rows: parsedRows,
        actorUid,
        ipAddress,
      });

      const pricing = await getChapterElevenPricingSnapshot();
      return NextResponse.json({
        ok: true,
        ...result,
        pricing,
      });
    }

    // ۲. عملیات‌های JSON استاندارد BFF
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || '');

    if (action === 'SYNC_CURRENCY_API') {
      const res = await syncCurrencyRatesFromApi({ actorUid, ipAddress });
      const pricing = await getChapterElevenPricingSnapshot();
      return NextResponse.json({ ok: true, ...res, pricing });
    }

    if (action === 'SET_MANUAL_RATE') {
      const res = await setManualCurrencyRate({
        currencyCode: String(body.currencyCode) as SupportedCurrencyCode,
        rateToman: Number(body.rateToman),
        safetyBufferPercent: Number(body.safetyBufferPercent ?? 1.5),
        noteFa: body.noteFa ? String(body.noteFa) : undefined,
        actorUid,
        ipAddress,
      });
      const pricing = await getChapterElevenPricingSnapshot();
      return NextResponse.json({ ok: true, ...res, pricing });
    }

    if (action === 'ROLLBACK_RATE') {
      const res = await rollbackCurrencyRate({
        historyId: Number(body.historyId),
        actorUid,
        ipAddress,
      });
      const pricing = await getChapterElevenPricingSnapshot();
      return NextResponse.json({ ok: true, ...res, pricing });
    }

    if (action === 'UPDATE_RULES') {
      const chatIdsRaw = Array.isArray(body.allowedTelegramChatIds)
        ? body.allowedTelegramChatIds.map((id) => String(id).trim()).filter(Boolean)
        : String(body.allowedTelegramChatIdsText || '')
            .split(/[,،\s]+/)
            .map((id) => id.trim())
            .filter(Boolean);

      const res = await updatePricingEngineRules({
        roundingStepToman: Number(body.roundingStepToman),
        roundingStrategy: String(body.roundingStrategy) as RoundingStrategy,
        enforceHardFloorLock: Boolean(body.enforceHardFloorLock),
        costBasisMode: String(body.costBasisMode) as CostBasisMode,
        maxPriceJumpWarnPercent: Number(body.maxPriceJumpWarnPercent),
        b2bDiscountPercent: Number(body.b2bDiscountPercent),
        allowedTelegramChatIds: chatIdsRaw,
        telegramBotUsername: String(
          body.telegramBotUsername || 'FooladGhollehPricingBot'
        ),
        actorUid,
        ipAddress,
      });
      const pricing = await getChapterElevenPricingSnapshot();
      return NextResponse.json({ ok: true, ...res, pricing });
    }

    if (action === 'GENERATE_CURRENCY_DRAFT') {
      const res = await generateCurrencyRecalcDraft({
        currencyCode: String(body.currencyCode || 'ALL') as
          | 'ALL'
          | SupportedCurrencyCode,
        actorUid,
        ipAddress,
      });
      const pricing = await getChapterElevenPricingSnapshot();
      return NextResponse.json({ ok: true, ...res, pricing });
    }

    if (action === 'SIMULATE_TELEGRAM_INGESTION') {
      const telegramChatId = String(body.telegramChatId || '').trim();
      const senderNameFa =
        String(body.senderNameFa || '').trim() || 'تامین‌کننده تلگرامی';
      const rawMessageText = String(body.rawMessageText || '');

      const allowedIds = await getAuthorizedTelegramChatIds();
      if (!allowedIds.includes(telegramChatId)) {
        await recordTelegramIngestionLog({
          telegramChatId: telegramChatId || 'UNKNOWN',
          senderNameFa,
          payloadKind: 'TEXT_LIST',
          fileName: null,
          rawLinesCount: rawMessageText.split('\n').filter(Boolean).length,
          matchedCount: 0,
          unmatchedCount: 0,
          status: 'REJECTED_UNAUTHORIZED',
          summaryFa: `درخواست از شناسه چت غیرمجاز (${telegramChatId || 'خالی'}) توسط فهرست سفید ربات مسدود شد.`,
        });
        const pricing = await getChapterElevenPricingSnapshot();
        return NextResponse.json(
          {
            ok: false,
            errorFa: `شناسه چت تلگرام «${telegramChatId}» در فهرست سفید چت‌های مجاز نیست و درخواست مسدود شد.`,
            pricing,
          },
          { status: 403 }
        );
      }

      const parsed = parseSupplierTextOrCsvLines(rawMessageText);
      const res = await createDraftFromSupplierSheet({
        sourceType: 'TELEGRAM_BOT',
        titleFa: `لیست قیمت ربات تلگرام — ${senderNameFa}`,
        sourceDetailFa: `ارسال‌شده از چت مجاز ${telegramChatId} (${parsed.rows.length} ردیف)`,
        rows: parsed.rows,
        telegramMeta: {
          telegramChatId,
          senderNameFa,
          payloadKind: 'TEXT_LIST',
          fileName: null,
        },
        actorUid,
        ipAddress,
      });
      const pricing = await getChapterElevenPricingSnapshot();
      return NextResponse.json({ ok: true, ...res, pricing });
    }

    if (action === 'UPDATE_DRAFT_ITEM') {
      const res = await updateDraftItemProposal({
        draftItemId: Number(body.draftItemId),
        proposedPriceToman:
          body.proposedPriceToman !== undefined
            ? Number(body.proposedPriceToman)
            : undefined,
        isSelectedForPublish:
          body.isSelectedForPublish !== undefined
            ? Boolean(body.isSelectedForPublish)
            : undefined,
        actorUid,
        ipAddress,
      });
      const pricing = await getChapterElevenPricingSnapshot();
      return NextResponse.json({ ok: true, ...res, pricing });
    }

    if (action === 'REVIEW_DRAFT') {
      const decision =
        String(body.decision) === 'APPROVE' ? 'APPROVE' : 'REJECT';
      const res = await publishOrRejectPriceDraft({
        draftId: Number(body.draftId),
        decision,
        reviewNoteFa: body.reviewNoteFa ? String(body.reviewNoteFa) : undefined,
        actorUid,
        ipAddress,
      });
      const pricing = await getChapterElevenPricingSnapshot();
      return NextResponse.json({ ok: true, ...res, pricing });
    }

    return NextResponse.json(
      { ok: false, errorFa: `عملیات «${action}» شناخته نشد.` },
      { status: 400 }
    );
  } catch (error) {
    if (error instanceof BffAuthenticationError) {
      return NextResponse.json(
        { ok: false, errorFa: error.message },
        { status: error.statusCode }
      );
    }
    const errorFa = sanitizePublicErrorMessage(
      error,
      'خطا در پردازش عملیات موتور قیمت‌گذاری.'
    );
    return NextResponse.json(
      {
        ok: false,
        errorFa,
      },
      { status: errorFa.includes('403') ? 403 : 400 }
    );
  }
}
