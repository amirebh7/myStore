import { z } from 'zod';
import {
  normalizePersianDigits,
  validateIranianNationalCode,
  validateIranianPostalCode,
} from '../validators/iranian-zod.ts';

export type OfficialInvoiceType = 'TYPE_1_LEGAL' | 'TYPE_2_NATURAL';
export type MoadianSubmissionStatus =
  | 'READY_TO_SEND'
  | 'SENT_TO_MOADIAN'
  | 'ACCEPTED'
  | 'REJECTED';
export type CourierCarrierCode = 'POST' | 'TIPAX' | 'POSTEX';
export type CourierShipmentStatus =
  | 'PENDING_BARCODE'
  | 'BARCODE_ISSUED'
  | 'LABEL_PRINTED'
  | 'IN_TRANSIT'
  | 'DELIVERED';

export const INVOICE_TYPE_LABELS_FA: Record<OfficialInvoiceType, string> = {
  TYPE_1_LEGAL: 'نوع ۱ — رسمی حقوقی / با اطلاعات کامل خریدار',
  TYPE_2_NATURAL: 'نوع ۲ — نقدی / مصرف‌کننده حقیقی',
};

export const MOADIAN_STATUS_LABELS_FA: Record<MoadianSubmissionStatus, string> = {
  READY_TO_SEND: 'آماده ارسال به کارپوشه',
  SENT_TO_MOADIAN: 'ارسال‌شده (در صف استعلام مودیان)',
  ACCEPTED: 'تاییدشده در کارپوشه سامانه مودیان',
  REJECTED: 'رد شده / نیازمند اصلاح',
};

export const CARRIER_LABELS_FA: Record<CourierCarrierCode, string> = {
  POST: 'پست پیشتاز جمهوری اسلامی ایران',
  TIPAX: 'تیپاکس (ارسال سریع بین‌شهری)',
  POSTEX: 'پستکس (هاب تجمیعی API چندسرویسه)',
};

export const SHIPMENT_STATUS_LABELS_FA: Record<CourierShipmentStatus, string> = {
  PENDING_BARCODE: 'در انتظار صدور بارکد API',
  BARCODE_ISSUED: 'بارکد صادر شد (آماده چاپ لیبل A5)',
  LABEL_PRINTED: 'لیبل A5 چاپ شد (آماده تحویل به مامور)',
  IN_TRANSIT: 'در مسیر ارسال به مقصد',
  DELIVERED: 'تحویل‌شده به گیرنده',
};

export interface TaxpayerProfileRecord {
  id: number;
  profileCode: string;
  memoryId: string;
  sellerTitleFa: string;
  sellerLegalNationalId: string;
  sellerEconomicCode: string;
  sellerPostalCode: string;
  sellerAddressFa: string;
  defaultVatRate: number;
  carpooshehEndpoint: string;
  sandboxMode: boolean;
  updatedByUid: string | null;
  updatedAt: string;
}

export interface TaxProductMappingRecord {
  id: number;
  variantId: number;
  sku: string;
  productTitleFa: string;
  sstid: string;
  sstidTitleFa: string;
  measurementUnitFa: string;
  vatRate: number;
  isExempt: boolean;
  unitPriceToman: number;
  updatedByUid: string | null;
  updatedAt: string;
}

export interface OfficialInvoiceLineItem {
  variantId: number;
  sku: string;
  titleFa: string;
  sstid: string;
  qty: number;
  unitPriceToman: number;
  discountToman: number;
  vatRate: number;
  vatAmountToman: number;
  lineTotalToman: number;
}

export interface OfficialTaxInvoiceRecord {
  id: number;
  invoiceNumber: string;
  orderNumber: string;
  invoiceType: OfficialInvoiceType;
  buyerTypeFa: string;
  buyerNameFa: string;
  buyerNationalOrLegalId: string;
  buyerEconomicCode: string;
  buyerPostalCode: string;
  buyerPhone: string;
  buyerAddressFa: string;
  items: OfficialInvoiceLineItem[];
  subtotalToman: number;
  discountTotalToman: number;
  vatTotalToman: number;
  payableTotalToman: number;
  taxId22: string;
  serialNumber10: string;
  moadianStatus: MoadianSubmissionStatus;
  moadianReferenceCode: string | null;
  moadianMessageFa: string;
  issuedByUid: string;
  sentAt: string | null;
  settledAt: string | null;
  createdAt: string;
}

export interface MoadianSubmissionLogRecord {
  id: number;
  logCode: string;
  invoiceId: number;
  invoiceNumber: string;
  taxId22: string;
  actionType: 'GENERATE_TAX_ID' | 'SEND_CARPOOSHEH' | 'INQUIRE_STATUS';
  statusAfter: MoadianSubmissionStatus;
  referenceCode: string | null;
  payloadSnapshotJson: Record<string, unknown>;
  responseMessageFa: string;
  actorUid: string;
  createdAt: string;
}

export interface CourierTrackingEvent {
  timeIso: string;
  locationFa: string;
  statusFa: string;
}

export interface CourierShipmentItemSummary {
  sku: string;
  titleFa: string;
  qty: number;
  unitPriceToman: number;
  serialCode?: string | null;
}

export interface CourierShipmentRecord {
  id: number;
  shipmentCode: string;
  orderNumber: string;
  originWarehouseId: number;
  originWarehouseNameFa: string;
  carrierCode: CourierCarrierCode;
  serviceNameFa: string;
  recipientNameFa: string;
  recipientPhone: string;
  destinationCityFa: string;
  recipientAddressFa: string;
  recipientPostalCode: string;
  weightGrams: number;
  declaredValueToman: number;
  quotedShippingToman: number;
  estimatedDaysFa: string;
  trackingBarcode: string | null;
  apiProviderRef: string | null;
  shipmentStatus: CourierShipmentStatus;
  batchPrintCount: number;
  lastPrintedAt: string | null;
  trackingHistory: CourierTrackingEvent[];
  itemsSummary: CourierShipmentItemSummary[];
  createdByUid: string;
  createdAt: string;
}

export interface CourierRateQuoteItem {
  carrierCode: CourierCarrierCode;
  carrierTitleFa: string;
  serviceNameFa: string;
  baseFeeToman: number;
  insuranceFeeToman: number;
  packagingFeeToman: number;
  totalShippingToman: number;
  estimatedDaysFa: string;
  supportsApiBarcode: boolean;
}

export interface ChapterSeventeenSnapshot {
  taxpayerProfile: TaxpayerProfileRecord;
  productMappings: TaxProductMappingRecord[];
  officialInvoices: OfficialTaxInvoiceRecord[];
  moadianLogs: MoadianSubmissionLogRecord[];
  courierShipments: CourierShipmentRecord[];
  kpis: {
    totalInvoicesCount: number;
    legalType1Count: number;
    acceptedMoadianCount: number;
    totalVatCollectedToman: number;
    barcodesIssuedCount: number;
    batchLabelsPrintedTotal: number;
  };
  generatedAtIso: string;
}

// ---------- Verhoeff Check-Digit Algorithm for 22-Character Moadian Tax ID ----------
const VERHOEFF_D: number[][] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];

const VERHOEFF_P: number[][] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

const VERHOEFF_INV = [0, 4, 3, 2, 1, 5, 6, 7, 8, 9];

function mapAlphanumericBodyToDigits(raw21: string): number[] {
  const digits: number[] = [];
  for (let i = 0; i < raw21.length; i += 1) {
    const ch = raw21[i];
    if (ch >= '0' && ch <= '9') {
      digits.push(Number(ch));
    } else {
      const code = raw21.charCodeAt(i);
      const mapped = String(code);
      for (let j = 0; j < mapped.length; j += 1) {
        digits.push(Number(mapped[j]));
      }
    }
  }
  return digits;
}

export function computeVerhoeffCheckDigit(rawBody: string): number {
  const digits = mapAlphanumericBodyToDigits(rawBody.toUpperCase());
  let c = 0;
  const reversed = [...digits].reverse();
  for (let i = 0; i < reversed.length; i += 1) {
    c = VERHOEFF_D[c][VERHOEFF_P[(i + 1) % 8][reversed[i]]];
  }
  return VERHOEFF_INV[c];
}

export function generateMoadianTaxId22(params: {
  memoryId: string;
  invoiceDate: Date;
  serialNum: number;
}): { taxId22: string; dateHex5: string; serialHex10: string } {
  const cleanMemory = normalizePersianDigits(params.memoryId)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6)
    .padStart(6, 'A');

  const daysSinceEpoch = Math.max(
    1,
    Math.floor(params.invoiceDate.getTime() / (1000 * 60 * 60 * 24))
  );
  const dateHex5 = daysSinceEpoch.toString(16).toUpperCase().padStart(5, '0').slice(-5);
  const serialHex10 = Math.max(1, Math.floor(params.serialNum))
    .toString(16)
    .toUpperCase()
    .padStart(10, '0')
    .slice(-10);

  const body21 = `${cleanMemory}${dateHex5}${serialHex10}`;
  const checkDigit = computeVerhoeffCheckDigit(body21);
  return {
    taxId22: `${body21}${checkDigit}`,
    dateHex5,
    serialHex10,
  };
}

export function validateMoadianTaxId22(taxId: string): {
  valid: boolean;
  normalized: string;
  reasonFa: string;
} {
  const normalized = normalizePersianDigits(taxId).trim().toUpperCase();
  if (!/^[A-Z0-9]{21}\d$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      reasonFa: 'شماره مالیاتی مودیان باید دقیقاً ۲۲ کاراکتر (۶ کاراکتر حافظه + ۵ کاراکتر تاریخ + ۱۰ کاراکتر سریال + ۱ رقم کنترلی) باشد.',
    };
  }
  const expected = computeVerhoeffCheckDigit(normalized.slice(0, 21));
  const actual = Number(normalized[21]);
  if (expected !== actual) {
    return {
      valid: false,
      normalized,
      reasonFa: `رقم کنترلی Verhoeff در شماره مالیاتی نامعتبر است (مورد انتظار: ${expected}، دریافت‌شده: ${actual}).`,
    };
  }
  return {
    valid: true,
    normalized,
    reasonFa: 'شماره مالیاتی ۲۲ کاراکتری کاملاً منطبق با استاندارد سامانه مودیان و الگوریتم Verhoeff است.',
  };
}

/**
 * اعتبارسنجی شناسه ملی ۱۱ رقمی اشخاص حقوقی ایران
 */
export function validateIranianLegalNationalId(raw: string): {
  valid: boolean;
  normalized: string;
  reasonFa: string;
} {
  const normalized = normalizePersianDigits(raw).replace(/[\s-]/g, '');
  if (!/^\d{11}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      reasonFa: 'شناسه ملی اشخاص حقوقی باید دقیقاً ۱۱ رقم عددی باشد.',
    };
  }
  if (/^(\d)\1{10}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      reasonFa: 'شناسه ملی حقوقی با ارقام تکراری نامعتبر است.',
    };
  }

  const dec = Number(normalized[9]) + 2;
  const weights = [29, 27, 23, 19, 17, 29, 27, 23, 19, 17];
  let sum = 0;
  for (let i = 0; i < 10; i += 1) {
    sum += (Number(normalized[i]) + dec) * weights[i];
  }
  let remainder = sum % 11;
  if (remainder === 10) remainder = 0;
  const actualCheck = Number(normalized[10]);

  if (remainder !== actualCheck) {
    return {
      valid: false,
      normalized,
      reasonFa: `رقم کنترلی شناسه ملی ۱۱ رقمی حقوقی نامعتبر است (انتظار: ${remainder}، رقم یازدهم: ${actualCheck}).`,
    };
  }

  return {
    valid: true,
    normalized,
    reasonFa: 'شناسه ملی ۱۱ رقمی حقوقی معتبر است.',
  };
}

export function validateBuyerTaxIdentity(input: {
  invoiceType: OfficialInvoiceType;
  buyerNameFa: string;
  buyerNationalOrLegalId?: string;
  buyerEconomicCode?: string;
  buyerPostalCode?: string;
}): {
  valid: boolean;
  normalizedId: string;
  normalizedEconomicCode: string;
  normalizedPostalCode: string;
  reasonFa: string;
} {
  const cleanId = normalizePersianDigits(input.buyerNationalOrLegalId ?? '').replace(/[\s-]/g, '');
  const cleanEcon = normalizePersianDigits(input.buyerEconomicCode ?? '').replace(/[\s-]/g, '');
  const cleanPostal = normalizePersianDigits(input.buyerPostalCode ?? '').replace(/[\s-]/g, '');

  if (input.invoiceType === 'TYPE_1_LEGAL') {
    if (!input.buyerNameFa || input.buyerNameFa.trim().length < 3) {
      return {
        valid: false,
        normalizedId: cleanId,
        normalizedEconomicCode: cleanEcon,
        normalizedPostalCode: cleanPostal,
        reasonFa: 'نام کامل شرکت یا خریدار در فاکتور رسمی نوع ۱ الزامی است.',
      };
    }

    const is11 = /^\d{11}$/.test(cleanId);
    const is10 = /^\d{10}$/.test(cleanId);
    if (!is11 && !is10) {
      return {
        valid: false,
        normalizedId: cleanId,
        normalizedEconomicCode: cleanEcon,
        normalizedPostalCode: cleanPostal,
        reasonFa: 'در فاکتور رسمی نوع ۱، شناسه ملی ۱۱ رقمی حقوقی یا کد ملی ۱۰ رقمی معتبر الزامی است.',
      };
    }

    if (is11) {
      const legalRes = validateIranianLegalNationalId(cleanId);
      if (!legalRes.valid) {
        return {
          valid: false,
          normalizedId: cleanId,
          normalizedEconomicCode: cleanEcon,
          normalizedPostalCode: cleanPostal,
          reasonFa: legalRes.reasonFa,
        };
      }
    } else {
      const natRes = validateIranianNationalCode(cleanId);
      if (!natRes.valid) {
        return {
          valid: false,
          normalizedId: cleanId,
          normalizedEconomicCode: cleanEcon,
          normalizedPostalCode: cleanPostal,
          reasonFa: natRes.reasonFa,
        };
      }
    }

    if (!/^\d{11,14}$/.test(cleanEcon)) {
      return {
        valid: false,
        normalizedId: cleanId,
        normalizedEconomicCode: cleanEcon,
        normalizedPostalCode: cleanPostal,
        reasonFa: 'در فاکتور رسمی نوع ۱، کد اقتصادی خریدار (۱۱ تا ۱۴ رقم) الزامی است.',
      };
    }

    const postalRes = validateIranianPostalCode(cleanPostal);
    if (!postalRes.valid) {
      return {
        valid: false,
        normalizedId: cleanId,
        normalizedEconomicCode: cleanEcon,
        normalizedPostalCode: cleanPostal,
        reasonFa: `در فاکتور رسمی نوع ۱: ${postalRes.reasonFa}`,
      };
    }
  } else {
    if (cleanId) {
      const natRes = validateIranianNationalCode(cleanId);
      if (!natRes.valid) {
        return {
          valid: false,
          normalizedId: cleanId,
          normalizedEconomicCode: cleanEcon,
          normalizedPostalCode: cleanPostal,
          reasonFa: natRes.reasonFa,
        };
      }
    }
    if (cleanPostal) {
      const postalRes = validateIranianPostalCode(cleanPostal);
      if (!postalRes.valid) {
        return {
          valid: false,
          normalizedId: cleanId,
          normalizedEconomicCode: cleanEcon,
          normalizedPostalCode: cleanPostal,
          reasonFa: postalRes.reasonFa,
        };
      }
    }
  }

  return {
    valid: true,
    normalizedId: cleanId,
    normalizedEconomicCode: cleanEcon,
    normalizedPostalCode: cleanPostal,
    reasonFa: 'اطلاعات هویتی خریدار منطبق با قوانین صورتحساب الکترونیکی تایید شد.',
  };
}

export function computeOfficialInvoiceTotals(
  rawLines: Array<{
    variantId: number;
    sku: string;
    titleFa: string;
    sstid: string;
    qty: number;
    unitPriceToman: number;
    discountToman: number;
    vatRate: number;
  }>
): {
  items: OfficialInvoiceLineItem[];
  subtotalToman: number;
  discountTotalToman: number;
  vatTotalToman: number;
  payableTotalToman: number;
} {
  let subtotalToman = 0;
  let discountTotalToman = 0;
  let vatTotalToman = 0;

  const items: OfficialInvoiceLineItem[] = rawLines.map((line) => {
    const gross = Math.max(0, Math.round(line.qty * line.unitPriceToman));
    const discount = Math.min(gross, Math.max(0, Math.round(line.discountToman)));
    const afterDiscount = gross - discount;
    const vatAmountToman = Math.round((afterDiscount * Math.max(0, line.vatRate)) / 100);
    const lineTotalToman = afterDiscount + vatAmountToman;

    subtotalToman += gross;
    discountTotalToman += discount;
    vatTotalToman += vatAmountToman;

    return {
      variantId: line.variantId,
      sku: line.sku,
      titleFa: line.titleFa,
      sstid: line.sstid,
      qty: line.qty,
      unitPriceToman: line.unitPriceToman,
      discountToman: discount,
      vatRate: line.vatRate,
      vatAmountToman,
      lineTotalToman,
    };
  });

  const payableTotalToman = subtotalToman - discountTotalToman + vatTotalToman;
  return {
    items,
    subtotalToman,
    discountTotalToman,
    vatTotalToman,
    payableTotalToman,
  };
}

export function buildMoadianInvoicePacketJson(params: {
  invoice: Pick<
    OfficialTaxInvoiceRecord,
    | 'invoiceNumber'
    | 'invoiceType'
    | 'taxId22'
    | 'serialNumber10'
    | 'buyerNameFa'
    | 'buyerNationalOrLegalId'
    | 'buyerEconomicCode'
    | 'buyerPostalCode'
    | 'subtotalToman'
    | 'discountTotalToman'
    | 'vatTotalToman'
    | 'payableTotalToman'
    | 'items'
    | 'createdAt'
  >;
  seller: Pick<
    TaxpayerProfileRecord,
    'memoryId' | 'sellerTitleFa' | 'sellerLegalNationalId' | 'sellerEconomicCode' | 'sellerPostalCode'
  >;
}): Record<string, unknown> {
  const inv = params.invoice;
  const isLegal = inv.invoiceType === 'TYPE_1_LEGAL';
  return {
    header: {
      taxid: inv.taxId22,
      indatim: new Date(inv.createdAt).getTime(),
      indati2m: new Date(inv.createdAt).getTime(),
      inty: isLegal ? 1 : 2,
      inno: inv.serialNumber10,
      inp: 1,
      ins: 1,
      tins: params.seller.sellerEconomicCode,
      tinb: isLegal ? inv.buyerEconomicCode : null,
      bid: inv.buyerNationalOrLegalId || null,
      bpc: inv.buyerPostalCode || null,
      tob: isLegal ? (inv.buyerNationalOrLegalId.length === 11 ? 2 : 1) : 1,
      tprdis: inv.subtotalToman * 10,
      tdis: inv.discountTotalToman * 10,
      tadis: (inv.subtotalToman - inv.discountTotalToman) * 10,
      tvam: inv.vatTotalToman * 10,
      tbill: inv.payableTotalToman * 10,
      setm: 1,
      cap: inv.payableTotalToman * 10,
    },
    body: inv.items.map((item) => ({
      sstid: item.sstid,
      sstt: item.titleFa,
      am: item.qty,
      mu: '1627',
      fee: item.unitPriceToman * 10,
      prdis: item.qty * item.unitPriceToman * 10,
      dis: item.discountToman * 10,
      adis: (item.qty * item.unitPriceToman - item.discountToman) * 10,
      vra: item.vatRate,
      vam: item.vatAmountToman * 10,
      tsstam: item.lineTotalToman * 10,
    })),
    payments: [
      {
        pmt: 4,
        pv: inv.payableTotalToman * 10,
      },
    ],
    metadata: {
      memoryId: params.seller.memoryId,
      sellerTitleFa: params.seller.sellerTitleFa,
      buyerNameFa: inv.buyerNameFa,
      invoiceNumber: inv.invoiceNumber,
      currencyNote: 'تمام مبالغ در بسته رسمی سامانه مودیان به ریال (معادل ۱۰ برابر تومان) درج شده است.',
    },
  };
}

export function quoteCourierRates(input: {
  weightGrams: number;
  declaredValueToman: number;
  destinationCityFa: string;
}): CourierRateQuoteItem[] {
  const weightKg = Math.max(0.5, input.weightGrams / 1000);
  const city = input.destinationCityFa.trim();
  const isMashhad = city.includes('مشهد');
  const isTehran = city.includes('تهران');
  const distanceFactor = isMashhad ? 0.72 : isTehran ? 1 : 1.15;

  const insuranceBase = Math.round(Math.min(180000, input.declaredValueToman * 0.002));

  const postBase = Math.round((78000 + Math.ceil(weightKg) * 24000) * distanceFactor);
  const postIns = Math.max(12000, insuranceBase);
  const postPack = 15000;

  const tipaxBase = Math.round((96000 + Math.ceil(weightKg) * 31000) * distanceFactor);
  const tipaxIns = Math.max(18000, Math.round(insuranceBase * 1.1));
  const tipaxPack = 20000;

  const postexBase = Math.round((82000 + Math.ceil(weightKg) * 26000) * distanceFactor);
  const postexIns = Math.max(14000, Math.round(insuranceBase * 0.95));
  const postexPack = 12000;

  return [
    {
      carrierCode: 'POSTEX',
      carrierTitleFa: CARRIER_LABELS_FA.POSTEX,
      serviceNameFa: 'پستکس پیشتاز تجمیعی API',
      baseFeeToman: postexBase,
      insuranceFeeToman: postexIns,
      packagingFeeToman: postexPack,
      totalShippingToman: postexBase + postexIns + postexPack,
      estimatedDaysFa: isMashhad ? '۱ روز کاری' : '۱ تا ۲ روز کاری',
      supportsApiBarcode: true,
    },
    {
      carrierCode: 'POST',
      carrierTitleFa: CARRIER_LABELS_FA.POST,
      serviceNameFa: 'پست پیشتاز قراردادی شرکت ملی پست',
      baseFeeToman: postBase,
      insuranceFeeToman: postIns,
      packagingFeeToman: postPack,
      totalShippingToman: postBase + postIns + postPack,
      estimatedDaysFa: isMashhad ? '۱ تا ۲ روز کاری' : '۲ تا ۴ روز کاری',
      supportsApiBarcode: true,
    },
    {
      carrierCode: 'TIPAX',
      carrierTitleFa: CARRIER_LABELS_FA.TIPAX,
      serviceNameFa: 'تیپاکس اکسپرس هوایی/زمینی پس‌کرایه/پیش‌کرایه',
      baseFeeToman: tipaxBase,
      insuranceFeeToman: tipaxIns,
      packagingFeeToman: tipaxPack,
      totalShippingToman: tipaxBase + tipaxIns + tipaxPack,
      estimatedDaysFa: isMashhad ? 'همان روز / فردا' : '۱ تا ۲ روز کاری',
      supportsApiBarcode: true,
    },
  ];
}

// ---------- Zod Request Schemas ----------
export const updateTaxpayerProfileSchema = z.object({
  memoryId: z
    .string()
    .transform((v) => normalizePersianDigits(v).trim().toUpperCase())
    .refine((v) => /^[A-Z0-9]{6}$/.test(v), 'شناسه یکتای حافظه مالیاتی باید دقیقاً ۶ کاراکتر انگلیسی یا عدد باشد.'),
  sellerTitleFa: z.string().min(3, 'عنوان مودی فروشنده حداقل ۳ کاراکتر است.'),
  sellerLegalNationalId: z
    .string()
    .transform((v) => normalizePersianDigits(v).replace(/[\s-]/g, ''))
    .refine((v) => validateIranianLegalNationalId(v).valid, 'شناسه ملی ۱۱ رقمی حقوقی فروشنده نامعتبر است.'),
  sellerEconomicCode: z
    .string()
    .transform((v) => normalizePersianDigits(v).replace(/[\s-]/g, ''))
    .refine((v) => /^\d{11,14}$/.test(v), 'کد اقتصادی فروشنده باید بین ۱۱ تا ۱۴ رقم باشد.'),
  sellerPostalCode: z
    .string()
    .transform((v) => normalizePersianDigits(v).replace(/[\s-]/g, ''))
    .refine((v) => validateIranianPostalCode(v).valid, 'کد پستی ۱۰ رقمی مودی فروشنده نامعتبر است.'),
  sellerAddressFa: z.string().min(8, 'نشانی قانونی مودی فروشنده الزامی است.'),
  defaultVatRate: z.coerce.number().int().min(0).max(30),
  sandboxMode: z.boolean(),
});

export const updateSstidMappingSchema = z.object({
  variantId: z.coerce.number().int().positive(),
  sstid: z
    .string()
    .transform((v) => normalizePersianDigits(v).replace(/[\s-]/g, ''))
    .refine((v) => /^\d{13}$/.test(v), 'شناسه کالا/خدمت سامانه مودیان (SSTID) باید دقیقاً ۱۳ رقم عددی باشد.'),
  sstidTitleFa: z.string().min(3, 'شرح شناسه کالا الزامی است.'),
  measurementUnitFa: z.string().min(1).max(24),
  vatRate: z.coerce.number().int().min(0).max(30),
  isExempt: z.boolean(),
});

export const issueOfficialInvoiceSchema = z.object({
  orderNumber: z.string().min(3, 'شماره سفارش مرجع الزامی است.'),
  invoiceType: z.enum(['TYPE_1_LEGAL', 'TYPE_2_NATURAL']),
  buyerNameFa: z.string().min(2, 'نام خریدار الزامی است.'),
  buyerNationalOrLegalId: z.string().optional().default(''),
  buyerEconomicCode: z.string().optional().default(''),
  buyerPostalCode: z.string().optional().default(''),
  buyerPhone: z.string().optional().default(''),
  buyerAddressFa: z.string().optional().default(''),
  items: z
    .array(
      z.object({
        variantId: z.coerce.number().int().positive(),
        qty: z.coerce.number().int().min(1).max(1000),
        discountToman: z.coerce.number().int().min(0).default(0),
      })
    )
    .min(1, 'حداقل یک قلم کالا برای صدور فاکتور رسمی الزامی است.'),
});

export const moadianActionSchema = z.object({
  invoiceId: z.coerce.number().int().positive(),
});

export const createCourierShipmentSchema = z.object({
  orderNumber: z.string().min(3, 'شماره سفارش الزامی است.'),
  originWarehouseId: z.coerce.number().int().positive(),
  carrierCode: z.enum(['POST', 'TIPAX', 'POSTEX']),
  recipientNameFa: z.string().min(2, 'نام گیرنده الزامی است.'),
  recipientPhone: z
    .string()
    .transform((v) => normalizePersianDigits(v).replace(/[\s-]/g, ''))
    .refine((v) => /^09\d{9}$/.test(v), 'شماره موبایل گیرنده باید ۱۱ رقم و با 09 شروع شود.'),
  destinationCityFa: z.string().min(2, 'شهر مقصد الزامی است.'),
  recipientAddressFa: z.string().min(6, 'آدرس گیرنده حداقل ۶ کاراکتر است.'),
  recipientPostalCode: z
    .string()
    .transform((v) => normalizePersianDigits(v).replace(/[\s-]/g, ''))
    .refine((v) => validateIranianPostalCode(v).valid, 'کد پستی ۱۰ رقمی گیرنده نامعتبر است.'),
  weightGrams: z.coerce.number().int().min(100).max(200000),
  declaredValueToman: z.coerce.number().int().min(50000),
  issueBarcodeImmediately: z.boolean().default(true),
  itemsSummary: z
    .array(
      z.object({
        sku: z.string().min(1),
        titleFa: z.string().min(1),
        qty: z.coerce.number().int().min(1),
        unitPriceToman: z.coerce.number().int().min(0),
      })
    )
    .optional()
    .default([]),
});

export const issueShipmentsBarcodeSchema = z.object({
  shipmentIds: z.array(z.coerce.number().int().positive()).min(1, 'حداقل یک مرسوله انتخاب کنید.'),
});

export const markBatchLabelsPrintedSchema = z.object({
  shipmentIds: z.array(z.coerce.number().int().positive()).min(1, 'حداقل یک لیبل انتخاب کنید.'),
  fontFamily: z.string().optional().default('VAZIRMATN'),
});

export const syncTrackingSchema = z.object({
  shipmentId: z.coerce.number().int().positive(),
});
