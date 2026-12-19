import { NextRequest, NextResponse } from 'next/server';
import { BffAuthenticationError, requireBffStaffActor } from '../../../../../lib/security/bff-actor.ts';
import { db } from '../../../../../src/db/index.ts';
import { productVariants } from '../../../../../src/db/schema.ts';
import { sanitizeSpreadsheetCell } from '../../../../../lib/reports/excel-exporter.ts';

export const dynamic = 'force-dynamic';

function csvCell(value: unknown): string {
  const safe = sanitizeSpreadsheetCell(value).replaceAll('"', '""');
  return `"${safe}"`;
}

/**
 * دانلود نمونه استاندارد فایل CSV لیست قیمت تامین‌کنندگان با SKUهای واقعی فروشگاه
 * (شامل ۱ ردیف عمدی زیر کف سود و ۱ SKU نامنطبق برای تست کامل موتور قیمت‌گذاری)
 */
export async function GET(req: NextRequest) {
  try {
    await requireBffStaffActor(req, 'APPROVE_TELEGRAM_PRICE');
  } catch (error) {
    if (error instanceof BffAuthenticationError) {
      return NextResponse.json({ ok: false, error: error.message }, { status: error.statusCode });
    }
    throw error;
  }

  let rows: Array<{
    sku: string;
    price: number;
    unit: string;
    replacement: number;
    note: string;
  }> = [];

  try {
    const variants = await db
      .select()
      .from(productVariants)
      .orderBy(productVariants.id)
      .limit(5);

    rows = variants.map((v, idx) => {
      if (idx === 1) {
        // ردیف عمدی زیر کف سود جهت تست قفل سخت کف سود
        return {
          sku: v.sku,
          price: Math.round(v.replacementCostToman * 1.03),
          unit: 'TOMAN',
          replacement: v.replacementCostToman,
          note: 'تست قفل کف سود (زیر حاشیه مجاز)',
        };
      }
      return {
        sku: v.sku,
        price: Math.round(v.priceToman * 1.06),
        unit: 'TOMAN',
        replacement: Math.round(v.replacementCostToman * 1.05),
        note: 'لیست قیمت جدید تامین‌کننده',
      };
    });
  } catch {
    rows = [
      {
        sku: 'TL-DRL-20V-PRO-YLW-2B',
        price: 12450000,
        unit: 'TOMAN',
        replacement: 9800000,
        note: 'لیست قیمت جدید تامین‌کننده',
      },
      {
        sku: 'TL-DRL-20V-PRO-SLATE-5A',
        price: 11800000,
        unit: 'TOMAN',
        replacement: 11400000,
        note: 'تست قفل کف سود (زیر حاشیه مجاز)',
      },
    ];
  }

  // اضافه کردن یک SKU نامنطبق جهت نمایش گزارش کدهای یافت‌نشده
  rows.push({
    sku: 'UNKNOWN-SUPPLIER-SKU-404',
    price: 8900000,
    unit: 'TOMAN',
    replacement: 7100000,
    note: 'کد نامنطبق برای تست گزارش خطا',
  });

  const csvLines = [
    'sku,price,currency_or_toman,replacement_cost_toman,note',
    ...rows.map(
      (r) =>
        `${csvCell(r.sku)},${r.price},${csvCell(r.unit)},${r.replacement},${csvCell(r.note)}`
    ),
  ];

  const bomCsv = `\uFEFF${csvLines.join('\r\n')}\r\n`;

  return new NextResponse(bomCsv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition':
        'attachment; filename="foolad-gholleh-supplier-price-template.csv"',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    },
  });
}
