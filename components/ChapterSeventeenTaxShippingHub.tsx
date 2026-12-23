'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Barcode,
  Building2,
  CheckCircle2,
  Code2,
  FileSpreadsheet,
  FileText,
  Package,
  Printer,
  RefreshCw,
  Send,
  ShieldCheck,
  Truck,
  UserCheck,
  X,
} from 'lucide-react';
import { formatJalaliDateTime, formatToman } from '../lib/jalali.ts';
import {
  buildMoadianInvoicePacketJson,
  CARRIER_LABELS_FA,
  INVOICE_TYPE_LABELS_FA,
  MOADIAN_STATUS_LABELS_FA,
  quoteCourierRates,
  SHIPMENT_STATUS_LABELS_FA,
  validateBuyerTaxIdentity,
  validateMoadianTaxId22,
  type ChapterSeventeenSnapshot,
  type CourierCarrierCode,
  type CourierShipmentRecord,
  type OfficialInvoiceType,
  type OfficialTaxInvoiceRecord,
} from '../lib/tax-shipping/moadian-postex-engine.ts';
import {
  A5ShippingLabelSheet,
  PRINT_FONT_OPTIONS,
  type PrintableOrderItem,
  type PrintTemplateDraft,
} from './ChapterEightPrintSheets.tsx';

type Ch17Tab = 'INVOICES_MOADIAN' | 'SSTID_PROFILE' | 'COURIER_LABELS';

const ACTOR_PROFILES: Array<{ uid: string; labelFa: string }> = [
  { uid: 'STAFF-FIN-01', labelFa: 'کارشناس مالی (فاکتور رسمی و مودیان)' },
  {
    uid: 'STAFF-WH-TOOLS-01',
    labelFa: 'مدیر انبار ۱ (بارکد، لیبل A5 و رهگیری)',
  },
  { uid: 'STAFF-SUPER-01', labelFa: 'مدیرکل سیستم (دسترسی کامل)' },
  { uid: 'STAFF-PRICE-01', labelFa: 'مدیر قیمت‌گذاری (فاقد مجوز فصل ۱۷)' },
];

export default function ChapterSeventeenTaxShippingHub({
  initialData = null,
}: {
  initialData?: ChapterSeventeenSnapshot | null;
}) {
  const [data, setData] = useState<ChapterSeventeenSnapshot | null>(initialData);
  const [loading, setLoading] = useState(!initialData);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<Ch17Tab>('INVOICES_MOADIAN');
  const [actorUid, setActorUid] = useState<string>('STAFF-FIN-01');
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Invoice creator state
  const [orderNumber, setOrderNumber] = useState('ORD-1404-9051');
  const [invoiceType, setInvoiceType] =
    useState<OfficialInvoiceType>('TYPE_1_LEGAL');
  const [buyerNameFa, setBuyerNameFa] = useState(
    'شرکت توسعه تجهیزات کارگاهی البرز (بامسئولیت محدود)'
  );
  const [buyerNationalOrLegalId, setBuyerNationalOrLegalId] =
    useState('14008253419');
  const [buyerEconomicCode, setBuyerEconomicCode] = useState('411654987321');
  const [buyerPostalCode, setBuyerPostalCode] = useState('1587643819');
  const [buyerPhone, setBuyerPhone] = useState('09124445566');
  const [buyerAddressFa, setBuyerAddressFa] = useState(
    'تهران، بزرگراه فتح، کیلومتر ۷، مجتمع صنعتی پارس، پلاک ۱۲'
  );
  const [selectedVariantId, setSelectedVariantId] = useState<number>(101);
  const [itemQty, setItemQty] = useState<number>(2);
  const [itemDiscountToman, setItemDiscountToman] = useState<number>(0);

  // Preview modals
  const [packetPreviewInvoice, setPacketPreviewInvoice] =
    useState<OfficialTaxInvoiceRecord | null>(null);
  const [printPreviewInvoice, setPrintPreviewInvoice] =
    useState<OfficialTaxInvoiceRecord | null>(null);

  // Taxpayer profile state
  const [memoryId, setMemoryId] = useState(
    initialData?.taxpayerProfile.memoryId || 'A1B2C3'
  );
  const [sellerTitleFa, setSellerTitleFa] = useState(
    initialData?.taxpayerProfile.sellerTitleFa || ''
  );
  const [sellerLegalNationalId, setSellerLegalNationalId] = useState(
    initialData?.taxpayerProfile.sellerLegalNationalId || ''
  );
  const [sellerEconomicCode, setSellerEconomicCode] = useState(
    initialData?.taxpayerProfile.sellerEconomicCode || ''
  );
  const [sellerPostalCode, setSellerPostalCode] = useState(
    initialData?.taxpayerProfile.sellerPostalCode || ''
  );
  const [sellerAddressFa, setSellerAddressFa] = useState(
    initialData?.taxpayerProfile.sellerAddressFa || ''
  );
  const [defaultVatRate, setDefaultVatRate] = useState<number>(
    initialData?.taxpayerProfile.defaultVatRate ?? 10
  );
  const [sandboxMode, setSandboxMode] = useState<boolean>(
    initialData?.taxpayerProfile.sandboxMode ?? true
  );

  // SSTID editor state
  const [editSstidVariantId, setEditSstidVariantId] = useState<number>(101);
  const [editSstidCode, setEditSstidCode] = useState<string>('2720000018412');
  const [editSstidTitleFa, setEditSstidTitleFa] = useState<string>(
    'دریل و پیچ‌گوشتی شارژی برقی صنعتی با باتری لیتیومی'
  );
  const [editSstidUnitFa, setEditSstidUnitFa] = useState<string>('دستگاه');
  const [editSstidVat, setEditSstidVat] = useState<number>(10);
  const [editSstidExempt, setEditSstidExempt] = useState<boolean>(false);

  // Courier & Batch A5 state
  const [shipOrderNumber, setShipOrderNumber] = useState('ORD-1404-9051');
  const [shipWarehouseId, setShipWarehouseId] = useState<number>(1);
  const [shipCarrier, setShipCarrier] = useState<CourierCarrierCode>('POSTEX');
  const [shipRecipientName, setShipRecipientName] = useState('مهندس علیرضا رضایی');
  const [shipRecipientPhone, setShipRecipientPhone] = useState('09123334455');
  const [shipCity, setShipCity] = useState('اصفهان');
  const [shipAddress, setShipAddress] = useState(
    'اصفهان، خیابان نظر میانی، کوچه شماره ۸، پلاک ۲۴'
  );
  const [shipPostalCode, setShipPostalCode] = useState('8173943185');
  const [shipWeightGrams, setShipWeightGrams] = useState<number>(2800);
  const [shipDeclaredValue, setShipDeclaredValue] =
    useState<number>(12900000);
  const [selectedShipmentIds, setSelectedShipmentIds] = useState<number[]>([]);
  const [labelFontFamily, setLabelFontFamily] = useState<string>('VAZIRMATN');
  const [batchA5PrintQueue, setBatchA5PrintQueue] = useState<
    CourierShipmentRecord[] | null
  >(null);

  useEffect(() => {
    if (initialData) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/bff/tax-shipping', {
          cache: 'no-store',
          credentials: 'include',
        });
        const json = (await res.json()) as {
          ok: boolean;
          data?: ChapterSeventeenSnapshot;
          error?: string;
        };
        if (active && json.ok && json.data) {
          setData(json.data);
          setMemoryId(json.data.taxpayerProfile.memoryId);
          setSellerTitleFa(json.data.taxpayerProfile.sellerTitleFa);
          setSellerLegalNationalId(
            json.data.taxpayerProfile.sellerLegalNationalId
          );
          setSellerEconomicCode(json.data.taxpayerProfile.sellerEconomicCode);
          setSellerPostalCode(json.data.taxpayerProfile.sellerPostalCode);
          setSellerAddressFa(json.data.taxpayerProfile.sellerAddressFa);
          setDefaultVatRate(json.data.taxpayerProfile.defaultVatRate);
          setSandboxMode(json.data.taxpayerProfile.sandboxMode);
        }
      } catch {
        // handled gracefully
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [initialData]);

  const callBffAction = async (
    action: string,
    payload: Record<string, unknown> = {}
  ) => {
    setBusyAction(action);
    setFeedback(null);
    try {
      const res = await fetch('/api/bff/tax-shipping', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'BFF-Client',
        },
        body: JSON.stringify({
          action,
          actorUid,
          ...payload,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: ChapterSeventeenSnapshot;
        messageFa?: string;
        error?: string;
        filename?: string;
        contentXml?: string;
      };
      if (!res.ok || !json.ok) {
        setFeedback({
          type: 'error',
          text: json.error || 'خطا در اجرای درخواست مالیاتی/پستی.',
        });
        return null;
      }
      if (json.data) {
        setData(json.data);
      }
      if (json.messageFa) {
        setFeedback({ type: 'success', text: json.messageFa });
      }
      return json;
    } catch {
      setFeedback({
        type: 'error',
        text: 'خطا در ارتباط با لایه BFF ماژول مالیات و ارسال.',
      });
      return null;
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadExcel = async (
    reportType: 'MOADIAN_TAX_LEDGER' | 'COURIER_SHIPMENTS'
  ) => {
    const json = await callBffAction('DOWNLOAD_CH17_EXCEL', { reportType });
    if (json?.contentXml && json.filename) {
      const blob = new Blob([json.contentXml], {
        type: 'application/vnd.ms-excel;charset=utf-8;',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = json.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
  };

  const liveIdentityCheck = useMemo(
    () =>
      validateBuyerTaxIdentity({
        invoiceType,
        buyerNameFa,
        buyerNationalOrLegalId,
        buyerEconomicCode,
        buyerPostalCode,
      }),
    [
      invoiceType,
      buyerNameFa,
      buyerNationalOrLegalId,
      buyerEconomicCode,
      buyerPostalCode,
    ]
  );

  const liveCourierQuotes = useMemo(
    () =>
      quoteCourierRates({
        weightGrams: shipWeightGrams,
        declaredValueToman: shipDeclaredValue,
        destinationCityFa: shipCity,
      }),
    [shipWeightGrams, shipDeclaredValue, shipCity]
  );

  const handleSelectSstidVariant = (nextVariantId: number) => {
    setEditSstidVariantId(nextVariantId);
    const matched = data?.productMappings.find(
      (m) => m.variantId === nextVariantId
    );
    if (matched) {
      setEditSstidCode(matched.sstid);
      setEditSstidTitleFa(matched.sstidTitleFa);
      setEditSstidUnitFa(matched.measurementUnitFa);
      setEditSstidVat(matched.vatRate);
      setEditSstidExempt(matched.isExempt);
    }
  };

  const handleIssueOfficialInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    await callBffAction('ISSUE_OFFICIAL_INVOICE', {
      orderNumber,
      invoiceType,
      buyerNameFa,
      buyerNationalOrLegalId,
      buyerEconomicCode,
      buyerPostalCode,
      buyerPhone,
      buyerAddressFa,
      items: [
        {
          variantId: selectedVariantId,
          qty: itemQty,
          discountToman: itemDiscountToman,
        },
      ],
    });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await callBffAction('UPDATE_TAXPAYER_PROFILE', {
      memoryId,
      sellerTitleFa,
      sellerLegalNationalId,
      sellerEconomicCode,
      sellerPostalCode,
      sellerAddressFa,
      defaultVatRate,
      sandboxMode,
    });
  };

  const handleSaveSstid = async (e: React.FormEvent) => {
    e.preventDefault();
    await callBffAction('UPDATE_SSTID_MAPPING', {
      variantId: editSstidVariantId,
      sstid: editSstidCode,
      sstidTitleFa: editSstidTitleFa,
      measurementUnitFa: editSstidUnitFa,
      vatRate: editSstidVat,
      isExempt: editSstidExempt,
    });
  };

  const handleCreateShipment = async (e: React.FormEvent) => {
    e.preventDefault();
    await callBffAction('CREATE_COURIER_SHIPMENT', {
      orderNumber: shipOrderNumber,
      originWarehouseId: shipWarehouseId,
      carrierCode: shipCarrier,
      recipientNameFa: shipRecipientName,
      recipientPhone: shipRecipientPhone,
      destinationCityFa: shipCity,
      recipientAddressFa: shipAddress,
      recipientPostalCode: shipPostalCode,
      weightGrams: shipWeightGrams,
      declaredValueToman: shipDeclaredValue,
      issueBarcodeImmediately: true,
    });
  };

  const handleBatchPrintA5 = async (shipmentsToPrint: CourierShipmentRecord[]) => {
    if (shipmentsToPrint.length === 0) return;
    const ids = shipmentsToPrint.map((s) => s.id);
    const json = await callBffAction('MARK_BATCH_LABELS_PRINTED', {
      shipmentIds: ids,
      fontFamily: labelFontFamily,
    });
    if (json?.ok && json.data) {
      const updated = json.data.courierShipments.filter((s) =>
        ids.includes(s.id)
      );
      setBatchA5PrintQueue(updated);
    } else if (actorUid !== 'STAFF-PRICE-01' && actorUid !== 'STAFF-FIN-01') {
      setBatchA5PrintQueue(shipmentsToPrint);
    }
  };

  const toggleShipmentSelected = (id: number) => {
    setSelectedShipmentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const a5PrintTemplate: PrintTemplateDraft = useMemo(
    () => ({
      templateKey: 'A5_SHIPPING_LABEL',
      titleFa: 'لیبل پستی رسمی پست/تیپاکس/پستکس (A5)',
      paperSize: 'A5',
      fontFamily: labelFontFamily,
      baseFontSizePx: 11,
      headingFontSizePx: 15,
      marginMm: 6,
      storeTitleFa:
        data?.taxpayerProfile.sellerTitleFa ||
        'بازرگانی ابزار و کمپینگ فجر گستر خراسان',
      senderPhone: '051-35421000',
      senderAddressFa:
        data?.taxpayerProfile.sellerAddressFa ||
        'مشهد، شهرک صنعتی توس، فاز ۲، قطعه ۴۱۸',
      senderPostalCode: data?.taxpayerProfile.sellerPostalCode || '9185643195',
      showBarcode: true,
      showSerialWarranty: true,
      showOrderNote: true,
      footerNoteFa:
        'مرسوله دارای بارکد رهگیری API سامانه مرسولات فجر گستر است.',
    }),
    [data, labelFontFamily]
  );

  const mapShipmentToPrintableOrder = (
    s: CourierShipmentRecord
  ): PrintableOrderItem => ({
    id: s.id,
    orderNumber: `${s.orderNumber} (${s.shipmentCode})`,
    warehouseId: s.originWarehouseId,
    salesChannel: 'STORE_WEB',
    status: s.shipmentStatus,
    shippingCarrier: s.carrierCode,
    trackingCode: s.trackingBarcode,
    totalAmountToman: s.declaredValueToman,
    recipientNameFa: s.recipientNameFa,
    recipientPhone: s.recipientPhone,
    recipientCityFa: s.destinationCityFa,
    recipientAddressFa: s.recipientAddressFa,
    recipientPostalCode: s.recipientPostalCode,
    packageWeightGrams: s.weightGrams,
    itemsSummaryJson: s.itemsSummary,
    createdAt: s.createdAt,
  });

  if (loading && !data) {
    return (
      <section
        dir="rtl"
        className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm text-center text-sm text-slate-500"
      >
        در حال بارگذاری زیرساخت مالیات، سامانه مودیان و ارسال پستی فصل ۱۷...
      </section>
    );
  }

  return (
    <section
      dir="rtl"
      className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7 shadow-sm space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-100 pb-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-bold text-emerald-800">
              <ShieldCheck className="w-4 h-4" />
              فصل ۱۷ — مالیات، سامانه مودیان و ارسال هوشمند
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-mono text-slate-700">
              MemoryID: {data?.taxpayerProfile.memoryId || 'A1B2C3'}
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            فاکتور رسمی تفکیک‌شده (حقوقی/حقیقی)، کارپوشه مودیان و چاپ دسته‌ای لیبل A5
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 max-w-3xl">
            صدور صورتحساب الکترونیکی نوع ۱ و ۲ با ارزش‌افزوده و شناسه ۱۳ رقمی کالا (SSTID)، تولید شماره مالیاتی ۲۲ کاراکتری Verhoeff، اتصال به پست/تیپاکس/پستکس و چاپ دسته‌ای لیبل A5.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="اپراتور تست RBAC فصل ۱۷"
            value={actorUid}
            onChange={(e) => setActorUid(e.target.value)}
            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
          >
            {ACTOR_PROFILES.map((p) => (
              <option key={p.uid} value={p.uid}>
                {p.labelFa}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void handleDownloadExcel('MOADIAN_TAX_LEDGER')}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 transition cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            اکسل مالیات مودیان
          </button>
          <button
            type="button"
            onClick={() => void handleDownloadExcel('COURIER_SHIPMENTS')}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-800 hover:bg-indigo-100 transition cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            اکسل مرسولات پستی
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs sm:text-sm font-medium flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Cards */}
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="text-[11px] font-semibold text-slate-500">
              فاکتورهای رسمی صادره
            </div>
            <div className="mt-1 text-xl font-extrabold text-slate-900 tabular-nums">
              {data.kpis.totalInvoicesCount}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="text-[11px] font-semibold text-slate-500">
              فاکتور حقوقی (نوع ۱)
            </div>
            <div className="mt-1 text-xl font-extrabold text-indigo-700 tabular-nums">
              {data.kpis.legalType1Count}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="text-[11px] font-semibold text-slate-500">
              تاییدشده در مودیان
            </div>
            <div className="mt-1 text-xl font-extrabold text-emerald-700 tabular-nums">
              {data.kpis.acceptedMoadianCount}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="text-[11px] font-semibold text-slate-500">
              جمع ارزش‌افزوده (تومان)
            </div>
            <div className="mt-1 text-base font-extrabold text-slate-900 tabular-nums">
              {formatToman(data.kpis.totalVatCollectedToman)}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="text-[11px] font-semibold text-slate-500">
              بارکدهای API صادرشده
            </div>
            <div className="mt-1 text-xl font-extrabold text-sky-700 tabular-nums">
              {data.kpis.barcodesIssuedCount}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="text-[11px] font-semibold text-slate-500">
              دفعات چاپ لیبل A5
            </div>
            <div className="mt-1 text-xl font-extrabold text-amber-700 tabular-nums">
              {data.kpis.batchLabelsPrintedTotal}
            </div>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('INVOICES_MOADIAN')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
            activeTab === 'INVOICES_MOADIAN'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <FileText className="w-4 h-4" />
          ۱. فاکتور رسمی حقوقی/حقیقی و سامانه مودیان
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('SSTID_PROFILE')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
            activeTab === 'SSTID_PROFILE'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <Building2 className="w-4 h-4" />
          ۲. شناسه‌های ۱۳ رقمی کالا (SSTID) و تنظیمات مودی
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('COURIER_LABELS')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
            activeTab === 'COURIER_LABELS'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <Truck className="w-4 h-4" />
          ۳. صدور بارکد پست/تیپاکس/پستکس و چاپ دسته‌ای لیبل A5
        </button>
      </div>

      {/* TAB 1: Official Invoices & Moadian */}
      {activeTab === 'INVOICES_MOADIAN' && data && (
        <div className="space-y-6">
          {/* Issue Form */}
          <form
            onSubmit={handleIssueOfficialInvoice}
            className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                صدور صورتحساب الکترونیکی رسمی و تولید شماره مالیاتی ۲۲ کاراکتری
              </h3>
              <div className="inline-flex rounded-xl border border-slate-300 bg-white p-1">
                <button
                  type="button"
                  onClick={() => setInvoiceType('TYPE_1_LEGAL')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    invoiceType === 'TYPE_1_LEGAL'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  نوع ۱ (حقوقی / رسمی)
                </button>
                <button
                  type="button"
                  onClick={() => setInvoiceType('TYPE_2_NATURAL')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    invoiceType === 'TYPE_2_NATURAL'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  نوع ۲ (حقیقی / مصرف‌کننده)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  شماره سفارش مرجع
                </label>
                <input
                  value={orderNumber}
                  onChange={(e) => setOrderNumber(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  نام شخص حقوقی / خریدار
                </label>
                <input
                  value={buyerNameFa}
                  onChange={(e) => setBuyerNameFa(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  {invoiceType === 'TYPE_1_LEGAL'
                    ? 'شناسه ملی ۱۱ رقمی حقوقی / کد ملی'
                    : 'کد ملی (اختیاری)'}
                </label>
                <input
                  value={buyerNationalOrLegalId}
                  onChange={(e) => setBuyerNationalOrLegalId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  کد اقتصادی خریدار {invoiceType === 'TYPE_1_LEGAL' ? '(الزامی)' : '(اختیاری)'}
                </label>
                <input
                  value={buyerEconomicCode}
                  onChange={(e) => setBuyerEconomicCode(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  کد پستی ۱۰ رقمی {invoiceType === 'TYPE_1_LEGAL' ? '(الزامی)' : ''}
                </label>
                <input
                  value={buyerPostalCode}
                  onChange={(e) => setBuyerPostalCode(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  موبایل خریدار
                </label>
                <input
                  value={buyerPhone}
                  onChange={(e) => setBuyerPhone(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  نشانی خریدار
                </label>
                <input
                  value={buyerAddressFa}
                  onChange={(e) => setBuyerAddressFa(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  کالا و شناسه ۱۳ رقمی (SSTID)
                </label>
                <select
                  value={selectedVariantId}
                  onChange={(e) => setSelectedVariantId(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  {data.productMappings.map((m) => (
                    <option key={m.variantId} value={m.variantId}>
                      {m.productTitleFa} — SSTID: {m.sstid} (VAT {m.vatRate}%)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  تعداد
                </label>
                <input
                  type="number"
                  min={1}
                  value={itemQty}
                  onChange={(e) => setItemQty(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  تخفیف سطر (تومان)
                </label>
                <input
                  type="number"
                  min={0}
                  value={itemDiscountToman}
                  onChange={(e) => setItemDiscountToman(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div
                className={`text-xs font-semibold flex items-center gap-1.5 ${
                  liveIdentityCheck.valid ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                <UserCheck className="w-4 h-4 shrink-0" />
                <span>{liveIdentityCheck.reasonFa}</span>
              </div>
              <button
                type="submit"
                disabled={busyAction !== null}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800 transition cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                صدور فاکتور رسمی و ساخت TaxID ۲۲ کاراکتری
              </button>
            </div>
          </form>

          {/* Invoices Table */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="min-w-full text-xs text-right">
              <thead className="bg-slate-100 text-slate-700 font-bold">
                <tr>
                  <th className="px-3 py-3">شماره فاکتور</th>
                  <th className="px-3 py-3">نوع / خریدار</th>
                  <th className="px-3 py-3">شماره مالیاتی ۲۲ کاراکتری</th>
                  <th className="px-3 py-3">جمع + VAT (تومان)</th>
                  <th className="px-3 py-3">وضعیت کارپوشه مودیان</th>
                  <th className="px-3 py-3">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {data.officialInvoices.map((inv) => {
                  const taxCheck = validateMoadianTaxId22(inv.taxId22);
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50">
                      <td className="px-3 py-3 align-top">
                        <div className="font-mono font-bold text-slate-900">
                          {inv.invoiceNumber}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          سفارش: {inv.orderNumber}
                        </div>
                      </td>
                      <td className="px-3 py-3 align-top">
                        <span
                          className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold mb-1 ${
                            inv.invoiceType === 'TYPE_1_LEGAL'
                              ? 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {INVOICE_TYPE_LABELS_FA[inv.invoiceType]}
                        </span>
                        <div className="font-bold text-slate-800">
                          {inv.buyerNameFa}
                        </div>
                        {inv.buyerNationalOrLegalId && (
                          <div className="text-[11px] font-mono text-slate-500">
                            شناسه/ملی: {inv.buyerNationalOrLegalId}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 align-top">
                        <div className="font-mono text-[11px] font-bold text-slate-900 bg-slate-100 px-2 py-1 rounded-lg inline-block">
                          {inv.taxId22}
                        </div>
                        <div className="text-[10px] text-emerald-700 mt-1">
                          {taxCheck.valid ? 'تایید Verhoeff معتبر' : 'نیاز به بررسی'}
                        </div>
                      </td>
                      <td className="px-3 py-3 align-top tabular-nums">
                        <div className="font-extrabold text-slate-900">
                          {formatToman(inv.payableTotalToman)}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          ارزش‌افزوده: {formatToman(inv.vatTotalToman)}
                        </div>
                      </td>
                      <td className="px-3 py-3 align-top">
                        <span
                          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold ${
                            inv.moadianStatus === 'ACCEPTED'
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : inv.moadianStatus === 'SENT_TO_MOADIAN'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-sky-50 text-sky-800 border border-sky-200'
                          }`}
                        >
                          {MOADIAN_STATUS_LABELS_FA[inv.moadianStatus]}
                        </span>
                        {inv.moadianReferenceCode && (
                          <div className="mt-1 font-mono text-[10px] text-slate-600">
                            Ref: {inv.moadianReferenceCode}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 align-top">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPacketPreviewInvoice(inv)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <Code2 className="w-3.5 h-3.5" />
                            JSON مودیان
                          </button>
                          <button
                            type="button"
                            onClick={() => setPrintPreviewInvoice(inv)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            چاپ رسمی A4
                          </button>
                          {inv.moadianStatus === 'READY_TO_SEND' && (
                            <button
                              type="button"
                              onClick={() =>
                                void callBffAction('SEND_TO_MOADIAN', {
                                  invoiceId: inv.id,
                                })
                              }
                              disabled={busyAction !== null}
                              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-700 cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                              ارسال به کارپوشه
                            </button>
                          )}
                          {inv.moadianStatus !== 'ACCEPTED' && (
                            <button
                              type="button"
                              onClick={() =>
                                void callBffAction('INQUIRE_MOADIAN_STATUS', {
                                  invoiceId: inv.id,
                                })
                              }
                              disabled={busyAction !== null}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              استعلام وضعیت
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Moadian Logs */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2">
            <h4 className="text-xs font-extrabold text-slate-800">
              تاریخچه ارتباط با کارپوشه سامانه مودیان
            </h4>
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {data.moadianLogs.slice(0, 8).map((lg) => (
                <div
                  key={lg.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white border border-slate-200 px-3 py-2 text-[11px]"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-slate-800">
                      {lg.invoiceNumber}
                    </span>
                    <span className="text-slate-600">{lg.responseMessageFa}</span>
                  </div>
                  <span className="text-slate-400 font-mono">
                    {formatJalaliDateTime(lg.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SSTID Mapping & Taxpayer Profile */}
      {activeTab === 'SSTID_PROFILE' && data && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleSaveProfile}
            className="rounded-2xl border border-slate-200 bg-slate-50/50 p-5 space-y-3"
          >
            <h3 className="text-sm font-extrabold text-slate-900">
              تنظیمات مودی فروشنده و حافظه مالیاتی (Taxpayer Profile)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  شناسه حافظه مالیاتی (۶ کاراکتر)
                </label>
                <input
                  value={memoryId}
                  onChange={(e) => setMemoryId(e.target.value.toUpperCase())}
                  maxLength={6}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  نرخ پیش‌فرض ارزش‌افزوده (%)
                </label>
                <input
                  type="number"
                  value={defaultVatRate}
                  onChange={(e) => setDefaultVatRate(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  عنوان قانونی مودی فروشنده
                </label>
                <input
                  value={sellerTitleFa}
                  onChange={(e) => setSellerTitleFa(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  شناسه ملی ۱۱ رقمی حقوقی
                </label>
                <input
                  value={sellerLegalNationalId}
                  onChange={(e) => setSellerLegalNationalId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  کد اقتصادی فروشنده
                </label>
                <input
                  value={sellerEconomicCode}
                  onChange={(e) => setSellerEconomicCode(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  کد پستی مبداء
                </label>
                <input
                  value={sellerPostalCode}
                  onChange={(e) => setSellerPostalCode(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>
              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sandboxMode}
                    onChange={(e) => setSandboxMode(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  فعال‌سازی محیط آزمایشی سندباکس مودیان
                </label>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  نشانی قانونی فروشنده
                </label>
                <input
                  value={sellerAddressFa}
                  onChange={(e) => setSellerAddressFa(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busyAction !== null}
              className="rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
            >
              ذخیره مشخصات مودی فروشنده
            </button>
          </form>

          <form
            onSubmit={handleSaveSstid}
            className="rounded-2xl border border-slate-200 bg-slate-50/50 p-5 space-y-3"
          >
            <h3 className="text-sm font-extrabold text-slate-900">
              نگاشت شناسه ۱۳ رقمی کالا (SSTID) و نرخ VAT اختصاصی
            </h3>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                انتخاب کالای فروشگاه
              </label>
              <select
                value={editSstidVariantId}
                onChange={(e) =>
                  handleSelectSstidVariant(Number(e.target.value))
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                {data.productMappings.map((m) => (
                  <option key={m.variantId} value={m.variantId}>
                    {m.sku} — {m.productTitleFa}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  شناسه ۱۳ رقمی کالا/خدمت (SSTID)
                </label>
                <input
                  value={editSstidCode}
                  onChange={(e) => setEditSstidCode(e.target.value)}
                  maxLength={13}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  واحد سنجش
                </label>
                <input
                  value={editSstidUnitFa}
                  onChange={(e) => setEditSstidUnitFa(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  شرح استاندارد شناسه کالا در جدول مودیان
                </label>
                <input
                  value={editSstidTitleFa}
                  onChange={(e) => setEditSstidTitleFa(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  نرخ ارزش‌افزوده کالا (%)
                </label>
                <input
                  type="number"
                  value={editSstidVat}
                  onChange={(e) => setEditSstidVat(Number(e.target.value))}
                  disabled={editSstidExempt}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>
              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editSstidExempt}
                    onChange={(e) => setEditSstidExempt(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  معاف از مالیات بر ارزش‌افزوده
                </label>
              </div>
            </div>
            <button
              type="submit"
              disabled={busyAction !== null}
              className="rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer"
            >
              ثبت شناسه ۱۳ رقمی کالا
            </button>
          </form>
        </div>
      )}

      {/* TAB 3: Post / Tipax / Postex & Batch A5 Labels */}
      {activeTab === 'COURIER_LABELS' && data && (
        <div className="space-y-6">
          {/* Rate Quotes + New Shipment */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <form
              onSubmit={handleCreateShipment}
              className="lg:col-span-2 rounded-2xl border border-slate-200 bg-slate-50/50 p-4 sm:p-5 space-y-3"
            >
              <h3 className="text-sm font-extrabold text-slate-900">
                ثبت مرسوله و صدور بارکد API از پست، تیپاکس یا پستکس
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    شماره سفارش
                  </label>
                  <input
                    value={shipOrderNumber}
                    onChange={(e) => setShipOrderNumber(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    انبار مبداء (کنترل دسترسی انبار)
                  </label>
                  <select
                    value={shipWarehouseId}
                    onChange={(e) => setShipWarehouseId(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value={1}>انبار #۱ — ابزارآلات صنعتی (مجاز برای مدیر ۱)</option>
                    <option value={2}>انبار #۲ — کمپینگ شرق (تست قفل انبار)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    سرویس‌دهنده پستی
                  </label>
                  <select
                    value={shipCarrier}
                    onChange={(e) =>
                      setShipCarrier(e.target.value as CourierCarrierCode)
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="POSTEX">{CARRIER_LABELS_FA.POSTEX}</option>
                    <option value="POST">{CARRIER_LABELS_FA.POST}</option>
                    <option value="TIPAX">{CARRIER_LABELS_FA.TIPAX}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    نام گیرنده
                  </label>
                  <input
                    value={shipRecipientName}
                    onChange={(e) => setShipRecipientName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    موبایل گیرنده
                  </label>
                  <input
                    value={shipRecipientPhone}
                    onChange={(e) => setShipRecipientPhone(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    شهر مقصد
                  </label>
                  <input
                    value={shipCity}
                    onChange={(e) => setShipCity(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    کد پستی ۱۰ رقمی گیرنده
                  </label>
                  <input
                    value={shipPostalCode}
                    onChange={(e) => setShipPostalCode(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    وزن مرسوله (گرم)
                  </label>
                  <input
                    type="number"
                    min={100}
                    value={shipWeightGrams}
                    onChange={(e) => setShipWeightGrams(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    ارزش بیمه‌شده (تومان)
                  </label>
                  <input
                    type="number"
                    min={50000}
                    value={shipDeclaredValue}
                    onChange={(e) =>
                      setShipDeclaredValue(Number(e.target.value))
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    آدرس کامل تحویل
                  </label>
                  <input
                    value={shipAddress}
                    onChange={(e) => setShipAddress(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busyAction !== null}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
              >
                <Barcode className="w-4 h-4" />
                ثبت مرسوله و صدور آنی بارکد پستی API
              </button>
            </form>

            {/* Live 3-Carrier Quotes */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
              <h4 className="text-xs font-extrabold text-slate-900">
                استعلام آنلاین کرایه ۳ سرویس‌دهنده ({shipCity} — {shipWeightGrams} گرم)
              </h4>
              <div className="space-y-2.5">
                {liveCourierQuotes.map((q) => (
                  <div
                    key={q.carrierCode}
                    onClick={() => setShipCarrier(q.carrierCode)}
                    className={`rounded-xl border p-3 cursor-pointer transition ${
                      shipCarrier === q.carrierCode
                        ? 'border-indigo-500 bg-indigo-50/50'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-900">
                        {q.carrierCode} — {q.estimatedDaysFa}
                      </span>
                      <span className="text-xs font-extrabold text-indigo-700 tabular-nums">
                        {formatToman(q.totalShippingToman)} تومان
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      {q.serviceNameFa}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Batch Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-100/70 p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-700">
                انتخاب‌شده: {selectedShipmentIds.length} مرسوله
              </span>
              <button
                type="button"
                disabled={selectedShipmentIds.length === 0 || busyAction !== null}
                onClick={() =>
                  void callBffAction('ISSUE_SHIPMENT_BARCODES', {
                    shipmentIds: selectedShipmentIds,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-sky-800 disabled:opacity-50 cursor-pointer"
              >
                <Barcode className="w-4 h-4" />
                صدور بارکد دسته‌ای API
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => {
                  const targets =
                    selectedShipmentIds.length > 0
                      ? data.courierShipments.filter((s) =>
                          selectedShipmentIds.includes(s.id)
                        )
                      : data.courierShipments;
                  void handleBatchPrintA5(targets);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                پیش‌نمایش و چاپ دسته‌ای لیبل A5
              </button>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-slate-600">
                فونت لیبل A5:
              </label>
              <select
                value={labelFontFamily}
                onChange={(e) => setLabelFontFamily(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                {PRINT_FONT_OPTIONS.map((f) => (
                  <option key={f.code} value={f.code}>
                    {f.labelFa}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Shipments Table */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="min-w-full text-xs text-right">
              <thead className="bg-slate-100 text-slate-700 font-bold">
                <tr>
                  <th className="px-3 py-3">انتخاب</th>
                  <th className="px-3 py-3">کد مرسوله / انبار</th>
                  <th className="px-3 py-3">گیرنده و مقصد</th>
                  <th className="px-3 py-3">سرویس / کرایه</th>
                  <th className="px-3 py-3">بارکد API و چاپ A5</th>
                  <th className="px-3 py-3">وضعیت و خط زمانی رهگیری</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {data.courierShipments.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-3 py-3 align-top">
                      <input
                        type="checkbox"
                        checked={selectedShipmentIds.includes(s.id)}
                        onChange={() => toggleShipmentSelected(s.id)}
                        className="rounded border-slate-300"
                      />
                    </td>
                    <td className="px-3 py-3 align-top">
                      <div className="font-mono font-bold text-slate-900">
                        {s.shipmentCode}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {s.originWarehouseNameFa}
                      </div>
                    </td>
                    <td className="px-3 py-3 align-top">
                      <div className="font-bold text-slate-900">
                        {s.recipientNameFa} ({s.destinationCityFa})
                      </div>
                      <div className="text-[11px] text-slate-500">
                        کد پستی: {s.recipientPostalCode} — {s.weightGrams} گرم
                      </div>
                    </td>
                    <td className="px-3 py-3 align-top tabular-nums">
                      <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 font-bold text-slate-800">
                        {s.carrierCode}
                      </span>
                      <div className="text-[11px] font-bold text-slate-700 mt-1">
                        {formatToman(s.quotedShippingToman)} تومان
                      </div>
                    </td>
                    <td className="px-3 py-3 align-top">
                      {s.trackingBarcode ? (
                        <div className="font-mono font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2 py-1 inline-block">
                          {s.trackingBarcode}
                        </div>
                      ) : (
                        <span className="text-amber-700 font-bold">
                          در انتظار صدور بارکد
                        </span>
                      )}
                      <div className="text-[11px] text-slate-500 mt-1">
                        دفعات چاپ A5: {s.batchPrintCount}
                      </div>
                    </td>
                    <td className="px-3 py-3 align-top space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 border border-indigo-200 px-2 py-1 text-[11px] font-bold text-indigo-800">
                          <Package className="w-3.5 h-3.5" />
                          {SHIPMENT_STATUS_LABELS_FA[s.shipmentStatus]}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void callBffAction('SYNC_COURIER_TRACKING', {
                              shipmentId: s.id,
                            })
                          }
                          disabled={busyAction !== null}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          به‌روزرسانی رهگیری
                        </button>
                      </div>
                      <div className="space-y-1">
                        {s.trackingHistory.slice(-2).map((ev, idx) => (
                          <div
                            key={idx}
                            className="text-[10px] text-slate-600 flex items-center gap-1.5"
                          >
                            <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                            <span>
                              {ev.statusFa} ({ev.locationFa})
                            </span>
                          </div>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* JSON Moadian Packet Preview Modal */}
      {packetPreviewInvoice && data && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[85vh] overflow-hidden flex flex-col border border-slate-200 shadow-2xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
              <div className="font-bold text-sm text-slate-900">
                پیش‌نمایش بسته JSON کارپوشه سامانه مودیان —{' '}
                {packetPreviewInvoice.invoiceNumber}
              </div>
              <button
                type="button"
                onClick={() => setPacketPreviewInvoice(null)}
                className="p-1.5 rounded-lg hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <pre
              dir="ltr"
              className="p-4 text-[11px] font-mono bg-slate-950 text-emerald-300 overflow-auto flex-1"
            >
              {JSON.stringify(
                buildMoadianInvoicePacketJson({
                  invoice: packetPreviewInvoice,
                  seller: data.taxpayerProfile,
                }),
                null,
                2
              )}
            </pre>
          </div>
        </div>
      )}

      {/* Printable Official A4 Tax Invoice Modal */}
      {printPreviewInvoice && data && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-6 border border-slate-200 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 print:hidden">
              <div className="font-extrabold text-sm text-slate-900">
                پیش‌نمایش چاپی صورتحساب رسمی فروش کالا و خدمات (A4)
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  چاپ فاکتور رسمی
                </button>
                <button
                  type="button"
                  onClick={() => setPrintPreviewInvoice(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="border-2 border-slate-900 rounded-xl p-4 space-y-4 text-xs">
              <div className="flex flex-wrap justify-between gap-3 border-b border-slate-300 pb-3">
                <div>
                  <div className="font-extrabold text-base text-slate-950">
                    صورتحساب الکترونیکی رسمی فروش کالا
                  </div>
                  <div className="text-slate-600 mt-1">
                    {printPreviewInvoice.buyerTypeFa}
                  </div>
                </div>
                <div className="text-left font-mono text-[11px] space-y-0.5">
                  <div>شماره فاکتور: {printPreviewInvoice.invoiceNumber}</div>
                  <div>شماره مالیاتی ۲۲ کاراکتری: {printPreviewInvoice.taxId22}</div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
                <div>
                  <div className="font-bold text-slate-900 mb-1">مشخصات فروشنده:</div>
                  <div>{data.taxpayerProfile.sellerTitleFa}</div>
                  <div>
                    شناسه ملی: {data.taxpayerProfile.sellerLegalNationalId} | کد اقتصادی:{' '}
                    {data.taxpayerProfile.sellerEconomicCode}
                  </div>
                  <div>
                    کد پستی: {data.taxpayerProfile.sellerPostalCode} —{' '}
                    {data.taxpayerProfile.sellerAddressFa}
                  </div>
                </div>
                <div>
                  <div className="font-bold text-slate-900 mb-1">مشخصات خریدار:</div>
                  <div>{printPreviewInvoice.buyerNameFa}</div>
                  <div>
                    شناسه/کد ملی: {printPreviewInvoice.buyerNationalOrLegalId || '—'} |
                    کد اقتصادی: {printPreviewInvoice.buyerEconomicCode || '—'}
                  </div>
                  <div>
                    کد پستی: {printPreviewInvoice.buyerPostalCode || '—'} —{' '}
                    {printPreviewInvoice.buyerAddressFa || '—'}
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto print:overflow-visible">
              <table className="w-full border-collapse border border-slate-400 text-[11px]">
                <thead className="bg-slate-200">
                  <tr>
                    <th className="border border-slate-400 p-2">شناسه کالا (SSTID)</th>
                    <th className="border border-slate-400 p-2">شرح کالا</th>
                    <th className="border border-slate-400 p-2">تعداد</th>
                    <th className="border border-slate-400 p-2">مبلغ واحد</th>
                    <th className="border border-slate-400 p-2">ارزش‌افزوده</th>
                    <th className="border border-slate-400 p-2">جمع کل (تومان)</th>
                  </tr>
                </thead>
                <tbody>
                  {printPreviewInvoice.items.map((item, idx) => (
                    <tr key={idx}>
                      <td className="border border-slate-400 p-2 font-mono">
                        {item.sstid}
                      </td>
                      <td className="border border-slate-400 p-2">{item.titleFa}</td>
                      <td className="border border-slate-400 p-2 text-center">
                        {item.qty}
                      </td>
                      <td className="border border-slate-400 p-2 tabular-nums">
                        {formatToman(item.unitPriceToman)}
                      </td>
                      <td className="border border-slate-400 p-2 tabular-nums">
                        {formatToman(item.vatAmountToman)} ({item.vatRate}%)
                      </td>
                      <td className="border border-slate-400 p-2 font-bold tabular-nums">
                        {formatToman(item.lineTotalToman)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>

              <div className="flex justify-end text-xs font-extrabold text-slate-950">
                مبلغ قابل پرداخت نهایی: {formatToman(printPreviewInvoice.payableTotalToman)} تومان
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Batch A5 Label Preview & Print Modal */}
      {batchA5PrintQueue && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-5 space-y-5 border border-slate-200 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 print:hidden">
              <div className="font-extrabold text-sm text-slate-900">
                چاپ دسته‌ای لیبل پستی A5 ({batchA5PrintQueue.length} برگه)
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  ارسال به چاپگر حرارتی A5
                </button>
                <button
                  type="button"
                  onClick={() => setBatchA5PrintQueue(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="space-y-6">
              {batchA5PrintQueue.map((s) => (
                <A5ShippingLabelSheet
                  key={s.id}
                  order={mapShipmentToPrintableOrder(s)}
                  template={a5PrintTemplate}
                  warehouseNameFa={s.originWarehouseNameFa}
                  isPrintMode
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
