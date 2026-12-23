'use client';

import React, { useState, useMemo, useCallback } from 'react';
import {
  BarChart3,
  Printer,
  FileSpreadsheet,
  Package,
  AlertTriangle,
  Save,
  CheckSquare,
  Square,
  UserCog,
  FileText,
  Truck,
  CheckCircle2,
  Sliders,
} from 'lucide-react';
import {
  formatJalaliDate,
  formatJalaliDateTime,
  formatToman,
} from '../lib/jalali.ts';
import type { FoundationSnapshot } from './ChapterOneWorkspace.tsx';
import JalaliRangeCalendar, {
  type JalaliDateRange,
} from './JalaliRangeCalendar.tsx';
import {
  A4SalesInvoiceSheet,
  A5ShippingLabelSheet,
  PRINT_FONT_OPTIONS,
  type PrintableOrderItem,
  type PrintTemplateDraft,
} from './ChapterEightPrintSheets.tsx';

export interface ActivePrintPayload {
  mode: 'A5_SHIPPING_LABEL' | 'A4_SALES_INVOICE' | 'SALES_REPORT_PDF';
  orders: PrintableOrderItem[];
  template: PrintTemplateDraft;
  jalaliRangeLabelFa: string;
  warehouseNameById: Record<number, string>;
}

interface ChapterEightAdminPanelHubProps {
  snapshot: FoundationSnapshot;
  onSnapshotUpdate: (next: FoundationSnapshot) => void;
  onActionMessage: (msg: { type: 'success' | 'error'; text: string }) => void;
  onTriggerPrintJob: (payload: ActivePrintPayload) => void;
}

const ORDER_STATUS_FA: Record<string, { label: string; tone: string }> = {
  PENDING_PAYMENT: { label: 'در انتظار پرداخت', tone: 'text-amber-700' },
  PAID: { label: 'پرداخت‌شده (آماده بسته‌بندی)', tone: 'text-blue-700' },
  PREPARING: { label: 'در حال بسته‌بندی و لیبل', tone: 'text-indigo-700' },
  DISPATCHED: { label: 'تحویل‌شده به ناوگان', tone: 'text-teal-700' },
  DELIVERED: { label: 'تحویل نهایی به مشتری', tone: 'text-emerald-700' },
  CANCELLED: { label: 'لغوشده', tone: 'text-red-700' },
};

const CARRIER_SHORT_FA: Record<string, string> = {
  POST: 'پست پیشتاز',
  TIPAX: 'تیپاکس',
  MASHHAD_COURIER: 'پیک شهری مشهد',
};

const DEFAULT_A5_TEMPLATE: PrintTemplateDraft = {
  templateKey: 'A5_SHIPPING_LABEL',
  titleFa: 'قالب استاندارد لیبل پستی و ارسال مرسوله (A5)',
  paperSize: 'A5',
  fontFamily: 'VAZIRMATN',
  baseFontSizePx: 12,
  headingFontSizePx: 16,
  marginMm: 8,
  storeTitleFa: 'فروشگاه تخصصی فولاد و قله — واحد لجستیک و ارسال',
  senderPhone: '051-38429000',
  senderAddressFa:
    'خراسان رضوی، مشهد، بلوار وکیل‌آباد، پلاک ۴۱۲، مرکز پردازش و بسته‌بندی فولاد و قله',
  senderPostalCode: '9177948115',
  showBarcode: true,
  showSerialWarranty: true,
  showOrderNote: true,
  footerNoteFa:
    'لطفاً هنگام تحویل مرسوله، سلامت فیزیکی کارتن و پلمپ امنیتی فولاد و قله را بررسی نمایید.',
};

const DEFAULT_A4_TEMPLATE: PrintTemplateDraft = {
  templateKey: 'A4_SALES_INVOICE',
  titleFa: 'قالب استاندارد فاکتور فروش و گارانتی کالا (A4)',
  paperSize: 'A4',
  fontFamily: 'VAZIRMATN',
  baseFontSizePx: 12,
  headingFontSizePx: 18,
  marginMm: 12,
  storeTitleFa: 'فولاد و قله — مرجع ابزارآلات صنعتی ساختمانی و تجهیزات کمپینگ',
  senderPhone: '051-38429000',
  senderAddressFa:
    'خراسان رضوی، مشهد، بلوار وکیل‌آباد، ساختمان مرکزی فولاد و قله، طبقه ۲',
  senderPostalCode: '9177948115',
  showBarcode: true,
  showSerialWarranty: true,
  showOrderNote: true,
  footerNoteFa:
    'کالاهای دارای شماره سریال ثبت‌شده در این فاکتور، از تاریخ صدور شامل گارانتی اصالت و سلامت فنی می‌باشند.',
};

function triggerBrowserFileDownload(
  content: string,
  fileName: string,
  mimeType: string
) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ChapterEightAdminPanelHub({
  snapshot,
  onSnapshotUpdate,
  onActionMessage,
  onTriggerPrintJob,
}: ChapterEightAdminPanelHubProps) {
  const [activeTab, setActiveTab] = useState<
    'SALES_REPORTS' | 'BATCH_PRINT_A5_A4' | 'DAILY_PARCELS_STOCK'
  >('SALES_REPORTS');
  const [busy, setBusy] = useState<boolean>(false);

  // Active RBAC Operator Selector
  const [actorUid, setActorUid] = useState<string>(
    snapshot.users?.[0]?.uid || 'STAFF-SUPER-01'
  );

  // Tab 1: Jalali Range State (default last 30 days, timezone-invariant for SSR/client hydration parity)
  const [jalaliRange, setJalaliRange] = useState<JalaliDateRange>(() => {
    const now = new Date();
    const from = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 29, 12, 0, 0)
    );
    const to = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 20, 29, 59, 999)
    );
    return {
      from,
      to,
      labelFa: `۳۰ روز اخیر (${formatJalaliDate(from)} تا ${formatJalaliDate(to)})`,
    };
  });

  // Tab 2: Print Designer State
  const [printMode, setPrintMode] = useState<
    'A5_SHIPPING_LABEL' | 'A4_SALES_INVOICE'
  >('A5_SHIPPING_LABEL');

  const initialA5 =
    snapshot.printTemplates?.find(
      (t) => t.templateKey === 'A5_SHIPPING_LABEL'
    ) || DEFAULT_A5_TEMPLATE;
  const [templateDraft, setTemplateDraft] =
    useState<PrintTemplateDraft>(initialA5);

  const [selectedOrderIds, setSelectedOrderIds] = useState<number[]>(() =>
    snapshot.orders.slice(0, 3).map((o) => o.id)
  );

  // Tab 3: Daily Parcels Filters
  const [carrierFilter, setCarrierFilter] = useState<string>('ALL');
  const [bulkTargetStatus, setBulkTargetStatus] = useState<string>('DISPATCHED');

  const staffUsers = useMemo(() => snapshot.users ?? [], [snapshot.users]);
  const activeStaff = useMemo(
    () => staffUsers.find((u) => u.uid === actorUid) || staffUsers[0] || null,
    [staffUsers, actorUid]
  );

  const warehouseNameById = useMemo(() => {
    const map: Record<number, string> = {};
    for (const w of snapshot.warehouses) {
      map[w.id] = w.nameFa;
    }
    return map;
  }, [snapshot.warehouses]);

  const exportHistoryList = useMemo(
    () => snapshot.adminReportExports ?? [],
    [snapshot.adminReportExports]
  );

  // Filtered Orders by Jalali Date Range
  const rangeOrders = useMemo(() => {
    const fromTs = jalaliRange.from.getTime();
    const toTs = jalaliRange.to.getTime();
    return snapshot.orders.filter((o) => {
      const ts = new Date(o.createdAt).getTime();
      return ts >= fromTs && ts <= toTs;
    });
  }, [snapshot.orders, jalaliRange]);

  const salesKpis = useMemo(() => {
    const totalSalesToman = rangeOrders.reduce(
      (sum, o) => sum + o.totalAmountToman,
      0
    );
    const count = rangeOrders.length;
    const avgOrderToman = count > 0 ? Math.round(totalSalesToman / count) : 0;
    const readyOrDispatchedCount = rangeOrders.filter((o) =>
      ['PAID', 'PREPARING', 'DISPATCHED', 'DELIVERED'].includes(o.status)
    ).length;

    const byChannelMap = new Map<string, { count: number; total: number }>();
    for (const o of rangeOrders) {
      const prev = byChannelMap.get(o.salesChannel) || { count: 0, total: 0 };
      byChannelMap.set(o.salesChannel, {
        count: prev.count + 1,
        total: prev.total + o.totalAmountToman,
      });
    }
    const channelBreakdown = Array.from(byChannelMap.entries()).map(
      ([channel, stats]) => ({
        channel,
        count: stats.count,
        total: stats.total,
        sharePct:
          totalSalesToman > 0
            ? Math.round((stats.total / totalSalesToman) * 100)
            : 0,
      })
    );

    return {
      totalSalesToman,
      count,
      avgOrderToman,
      readyOrDispatchedCount,
      channelBreakdown,
    };
  }, [rangeOrders]);

  // Low-Stock Alerts across warehouses
  const lowStockRows = useMemo(() => {
    const prodMap = new Map(snapshot.products.map((p) => [p.id, p]));
    const varMap = new Map(snapshot.variants.map((v) => [v.id, v]));
    return snapshot.stocks
      .map((s) => {
        const v = varMap.get(s.variantId);
        const p = v ? prodMap.get(v.productId) : undefined;
        const sellable = s.onHand - s.reserved;
        return {
          stockId: s.id,
          sku: v?.sku || `#${s.variantId}`,
          productTitleFa: p?.titleFa || 'کالا',
          variantFa: v ? `${v.colorFa} · ${v.sizeOrModelFa}` : '—',
          warehouseId: s.warehouseId,
          warehouseNameFa: warehouseNameById[s.warehouseId] || `#${s.warehouseId}`,
          onHand: s.onHand,
          reserved: s.reserved,
          sellable,
          reorderPoint: s.reorderPoint,
          isCritical: sellable <= s.reorderPoint,
        };
      })
      .filter((row) => row.sellable <= row.reorderPoint + 5)
      .sort((a, b) => a.sellable - a.reorderPoint - (b.sellable - b.reorderPoint));
  }, [snapshot.stocks, snapshot.variants, snapshot.products, warehouseNameById]);

  const filteredParcels = useMemo(() => {
    if (carrierFilter === 'ALL') return snapshot.orders;
    return snapshot.orders.filter((o) => o.shippingCarrier === carrierFilter);
  }, [snapshot.orders, carrierFilter]);

  const selectedPrintableOrders = useMemo(() => {
    const picked = snapshot.orders.filter((o) => selectedOrderIds.includes(o.id));
    return picked.length > 0 ? picked : snapshot.orders.slice(0, 1);
  }, [snapshot.orders, selectedOrderIds]);

  const handleSwitchPrintMode = (
    nextMode: 'A5_SHIPPING_LABEL' | 'A4_SALES_INVOICE'
  ) => {
    setPrintMode(nextMode);
    const saved = snapshot.printTemplates?.find(
      (t) => t.templateKey === nextMode
    );
    if (saved) {
      setTemplateDraft({
        templateKey: nextMode,
        titleFa: saved.titleFa,
        paperSize: saved.paperSize,
        fontFamily: saved.fontFamily,
        baseFontSizePx: saved.baseFontSizePx,
        headingFontSizePx: saved.headingFontSizePx,
        marginMm: saved.marginMm,
        storeTitleFa: saved.storeTitleFa,
        senderPhone: saved.senderPhone,
        senderAddressFa: saved.senderAddressFa,
        senderPostalCode: saved.senderPostalCode,
        showBarcode: saved.showBarcode,
        showSerialWarranty: saved.showSerialWarranty,
        showOrderNote: saved.showOrderNote,
        footerNoteFa: saved.footerNoteFa,
      });
    } else {
      setTemplateDraft(
        nextMode === 'A4_SALES_INVOICE'
          ? DEFAULT_A4_TEMPLATE
          : DEFAULT_A5_TEMPLATE
      );
    }
  };

  const toggleOrderSelection = (orderId: number) => {
    setSelectedOrderIds((prev) =>
      prev.includes(orderId)
        ? prev.filter((id) => id !== orderId)
        : [...prev, orderId]
    );
  };

  const callAdminBff = useCallback(
    async (payload: Record<string, unknown>) => {
      setBusy(true);
      try {
        const res = await fetch('/api/bff/admin-panel', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'BFF-Client',
          },
          body: JSON.stringify({
            ...payload,
            actorUid,
          }),
        });
        const json = await res.json();
        if (json.snapshot) {
          onSnapshotUpdate(json.snapshot);
        }
        if (!res.ok || !json.ok) {
          throw new Error(json.error || 'عملیات پنل مدیریت فصل ۸ ناموفق بود.');
        }
        onActionMessage({
          type: 'success',
          text: json.message || 'عملیات با موفقیت انجام شد.',
        });
        return json;
      } catch (err) {
        onActionMessage({
          type: 'error',
          text:
            err instanceof Error
              ? err.message
              : 'خطا در ارتباط با لایه BFF پنل مدیریت.',
        });
        return null;
      } finally {
        setBusy(false);
      }
    },
    [actorUid, onSnapshotUpdate, onActionMessage]
  );

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    await callAdminBff({
      action: 'SAVE_PRINT_TEMPLATE',
      ...templateDraft,
    });
  };

  const handleDownloadExcel = async (
    reportType: 'SALES_RANGE' | 'LOW_STOCK' | 'DAILY_PARCELS'
  ) => {
    const res = await callAdminBff({
      action: 'DOWNLOAD_EXCEL_REPORT',
      reportType,
      fromIso: jalaliRange.from.toISOString(),
      toIso: jalaliRange.to.toISOString(),
      jalaliRangeLabelFa: jalaliRange.labelFa,
    });
    if (res?.contentXml && res?.fileName) {
      triggerBrowserFileDownload(
        String(res.contentXml),
        String(res.fileName),
        'application/vnd.ms-excel;charset=utf-8'
      );
    }
  };

  const handleExecuteBatchPrintPdf = async (
    mode: 'A5_SHIPPING_LABEL' | 'A4_SALES_INVOICE' | 'SALES_REPORT_PDF'
  ) => {
    const targetOrders =
      mode === 'SALES_REPORT_PDF' ? rangeOrders : selectedPrintableOrders;
    const reportType =
      mode === 'A5_SHIPPING_LABEL'
        ? 'BATCH_A5_LABELS'
        : mode === 'A4_SALES_INVOICE'
          ? 'BATCH_A4_INVOICES'
          : 'SALES_RANGE';

    const summaryFa =
      mode === 'SALES_REPORT_PDF'
        ? `خروجی چاپی/PDF گزارش فروش بازه‌ای شامل ${targetOrders.length} سفارش (${jalaliRange.labelFa}).`
        : `چاپ دسته‌ای ${targetOrders.length} برگه ${
            mode === 'A5_SHIPPING_LABEL' ? 'لیبل آدرس A5' : 'فاکتور فروش A4'
          } با فونت ${templateDraft.fontFamily} (${templateDraft.baseFontSizePx}px).`;

    await callAdminBff({
      action: 'LOG_BATCH_PRINT',
      reportType,
      jalaliDateRangeFa: jalaliRange.labelFa,
      recordCount: targetOrders.length,
      summaryFa,
    });

    onTriggerPrintJob({
      mode,
      orders: targetOrders,
      template: templateDraft,
      jalaliRangeLabelFa: jalaliRange.labelFa,
      warehouseNameById,
    });
  };

  const handleBulkStatusUpdate = async () => {
    await callAdminBff({
      action: 'BULK_UPDATE_ORDERS',
      orderIds: selectedOrderIds,
      targetStatus: bulkTargetStatus,
    });
  };

  return (
    <section
      id="chapter-8-hub"
      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-6"
    >
      {/* Header + RBAC Operator Switcher */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-6">
        <div className="space-y-2">
          <div className="text-xs text-slate-500">
            <span>فصل ۸ نقشه راه</span>
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span>پنل مدیریت فارسی و تقویم شمسی</span>
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span>چاپ دسته‌ای A5 / A4 با فونت قابل تغییر</span>
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span>خروجی واقعی Excel و PDF</span>
          </div>
          <h2 className="text-2xl font-bold text-slate-900">
            پنل مدیریت فارسی، کارگاه چاپ دسته‌ای A5/A4 و گزارش‌های Excel/PDF
          </h2>
          <p className="text-sm text-slate-600 max-w-3xl">
            پایش فروش در بازه‌های دقیق تقویم شمسی، طراحی و ذخیره قالب چاپ لیبل
            آدرس A5 و فاکتور فروش A4 با فونت و اندازه دلخواه در دیتابیس، مدیریت
            گروهی بسته‌های روزانه، هشدار کالاهای رو به اتمام و دانلود واقعی فایل
            Excel راست‌به‌چپ.
          </p>
        </div>

        {/* Active RBAC Operator Switcher */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 w-full sm:min-w-[320px] sm:max-w-md space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
              <UserCog className="w-3.5 h-3.5 text-blue-600" />
              <span>مدیر / اپراتور فعال پنل (کنترل RBAC)</span>
            </span>
            <span className="font-mono text-[11px] text-slate-500">
              {activeStaff?.uid}
            </span>
          </div>
          <select
            value={actorUid}
            onChange={(e) => setActorUid(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600"
          >
            {staffUsers.map((u) => (
              <option key={u.uid} value={u.uid}>
                {u.fullNameFa || u.email} — [{u.roles.join(' + ')}]
              </option>
            ))}
          </select>
          <div className="text-[11px] text-slate-600">
            انبارهای مجاز:{' '}
            <span className="font-mono text-slate-900">
              {activeStaff?.allowedWarehouseIds?.length
                ? activeStaff.allowedWarehouseIds.map((id) => `#${id}`).join('، ')
                : 'بدون دسترسی انبار'}
            </span>
          </div>
        </div>
      </div>

      {/* Single-line Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto pb-px">
        <button
          type="button"
          onClick={() => setActiveTab('SALES_REPORTS')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'SALES_REPORTS'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>داشبورد فروش شمسی و گزارش Excel/PDF</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('BATCH_PRINT_A5_A4')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'BATCH_PRINT_A5_A4'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Printer className="w-4 h-4" />
          <span>
            چاپ دسته‌ای لیبل A5 و فاکتور A4 ({formatToman(selectedOrderIds.length)}{' '}
            انتخابی)
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('DAILY_PARCELS_STOCK')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'DAILY_PARCELS_STOCK'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>
            بسته‌های روزانه و کالاهای کم‌موجود ({formatToman(lowStockRows.length)}{' '}
            هشدار)
          </span>
        </button>
      </div>

      {/* TAB 1: JALALI SALES DASHBOARD & EXCEL / PDF REPORTS */}
      {activeTab === 'SALES_REPORTS' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Interactive Jalali Calendar & Export Controls */}
          <div className="lg:col-span-4 space-y-4">
            <JalaliRangeCalendar range={jalaliRange} onChange={setJalaliRange} />

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="text-xs font-bold text-slate-900">
                خروجی مستقیم گزارش‌های مدیریتی (Excel / PDF)
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                فایل‌های Excel با جهت راست‌به‌چپ، سرستون‌های فارسی و ایمن‌سازی
                فرمول تولید و مستقیماً دانلود می‌شوند.
              </p>

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDownloadExcel('SALES_RANGE')}
                  className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>دانلود اکسل گزارش فروش بازه‌ای (.xls)</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleExecuteBatchPrintPdf('SALES_REPORT_PDF')}
                  className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 disabled:opacity-50"
                >
                  <FileText className="w-4 h-4" />
                  <span>چاپ / ذخیره PDF گزارش فروش بازه‌ای</span>
                </button>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDownloadExcel('LOW_STOCK')}
                    className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 disabled:opacity-50"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>اکسل کم‌موجود</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDownloadExcel('DAILY_PARCELS')}
                    className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 disabled:opacity-50"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>اکسل بسته‌ها</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: KPIs + Channel Breakdown + Filtered Sales Table + Export History */}
          <div className="lg:col-span-8 space-y-6">
            {/* 4 Tabular KPI Cards */}
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
                <div className="text-xs text-slate-500">فروش کل بازه شمسی</div>
                <div className="text-lg font-bold font-mono tabular-nums text-slate-900">
                  {formatToman(salesKpis.totalSalesToman)}
                </div>
                <div className="text-[11px] text-slate-400">تومان</div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
                <div className="text-xs text-slate-500">سفارش‌های بازه</div>
                <div className="text-lg font-bold font-mono tabular-nums text-blue-700">
                  {formatToman(salesKpis.count)}
                </div>
                <div className="text-[11px] text-slate-400">سفارش ثبت‌شده</div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
                <div className="text-xs text-slate-500">میانگین سبد خرید</div>
                <div className="text-lg font-bold font-mono tabular-nums text-slate-900">
                  {formatToman(salesKpis.avgOrderToman)}
                </div>
                <div className="text-[11px] text-slate-400">تومان / سفارش</div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
                <div className="text-xs text-slate-500">بسته‌های فعال/تحویلی</div>
                <div className="text-lg font-bold font-mono tabular-nums text-emerald-700">
                  {formatToman(salesKpis.readyOrDispatchedCount)}
                </div>
                <div className="text-[11px] text-slate-400">مرسوله تاییدشده</div>
              </div>
            </div>

            {/* Channel Breakdown Bars */}
            {salesKpis.channelBreakdown.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    سهم فروش به تفکیک کانال فروش در بازه انتخابی
                  </h3>
                  <span className="text-xs text-slate-500">
                    {jalaliRange.labelFa}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {salesKpis.channelBreakdown.map((ch) => (
                    <div key={ch.channel} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-semibold text-slate-800">
                          {ch.channel} ({formatToman(ch.count)} سفارش)
                        </span>
                        <span className="font-mono tabular-nums text-slate-900">
                          {formatToman(ch.total)} تومان ({formatToman(ch.sharePct)}٪)
                        </span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-600 rounded-full"
                          style={{ width: `${Math.max(4, ch.sharePct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Filtered Sales Table */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  ریز سفارش‌های بازه شمسی انتخاب‌شده
                </h3>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {formatToman(rangeOrders.length)} ردیف
                </span>
              </div>
              {rangeOrders.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  در بازه شمسی انتخاب‌شده سفارشی ثبت نشده است؛ بازه را روی «۳۰
                  روز اخیر» یا «کل دوره» قرار دهید.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-slate-50/70 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-4 font-semibold">شماره سفارش</th>
                        <th className="py-2.5 px-4 font-semibold">تاریخ شمسی</th>
                        <th className="py-2.5 px-4 font-semibold">خریدار / مقصد</th>
                        <th className="py-2.5 px-4 font-semibold">ناوگان / کانال</th>
                        <th className="py-2.5 px-4 font-semibold">وضعیت</th>
                        <th className="py-2.5 px-4 font-semibold">مبلغ کل</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {rangeOrders.map((ord) => {
                        const st = ORDER_STATUS_FA[ord.status] || {
                          label: ord.status,
                          tone: 'text-slate-700',
                        };
                        return (
                          <tr key={ord.id} className="hover:bg-slate-50/60">
                            <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                              {ord.orderNumber}
                            </td>
                            <td className="py-3 px-4 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                              {formatJalaliDateTime(ord.createdAt)}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-medium text-slate-900">
                                {ord.recipientNameFa || 'مشتری فروشگاه'}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {ord.recipientCityFa || 'مشهد'} · انبار #
                                {ord.warehouseId}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-[11px] whitespace-nowrap">
                              <div className="font-semibold text-slate-800">
                                {CARRIER_SHORT_FA[ord.shippingCarrier] ||
                                  ord.shippingCarrier}
                              </div>
                              <div className="font-mono text-slate-400">
                                {ord.salesChannel}
                              </div>
                            </td>
                            <td
                              className={`py-3 px-4 font-semibold whitespace-nowrap ${st.tone}`}
                            >
                              {st.label}
                            </td>
                            <td className="py-3 px-4 font-mono font-bold tabular-nums text-slate-900 whitespace-nowrap">
                              {formatToman(ord.totalAmountToman)} ت
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Export & Print Audit History */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-900">
                  تاریخچه خروجی‌های Excel/PDF و چاپ دسته‌ای ثبت‌شده در PostgreSQL
                </h3>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  {formatToman(exportHistoryList.length)} سند
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                {exportHistoryList.slice(0, 6).map((ex) => (
                  <div
                    key={ex.id}
                    className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-semibold text-slate-900">
                        <span className="font-mono">{ex.exportCode}</span> ·{' '}
                        {ex.reportType} ({ex.exportFormat})
                      </div>
                      <div className="text-[11px] text-slate-600">
                        {ex.summaryFa}
                      </div>
                    </div>
                    <div className="text-left font-mono text-[11px] text-slate-500">
                      <div>اپراتور: {ex.actorUid}</div>
                      <div>{formatJalaliDateTime(ex.createdAt)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: BATCH A5 LABEL & A4 INVOICE DESIGNER WITH CONFIGURABLE FONT */}
      {activeTab === 'BATCH_PRINT_A5_A4' && (
        <div className="space-y-6">
          {/* Document Mode + Order Batch Picker Bar */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-700 ml-1">
                نوع سند چاپی:
              </span>
              <button
                type="button"
                onClick={() => handleSwitchPrintMode('A5_SHIPPING_LABEL')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  printMode === 'A5_SHIPPING_LABEL'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                لیبل آدرس پستی (A5)
              </button>
              <button
                type="button"
                onClick={() => handleSwitchPrintMode('A4_SALES_INVOICE')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  printMode === 'A4_SALES_INVOICE'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                فاکتور فروش و گارانتی (A4)
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setSelectedOrderIds(snapshot.orders.map((o) => o.id))
                }
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                انتخاب همه ({formatToman(snapshot.orders.length)})
              </button>
              <button
                type="button"
                disabled={busy || selectedPrintableOrders.length === 0}
                onClick={() => handleExecuteBatchPrintPdf(printMode)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Printer className="w-4 h-4" />
                <span>
                  چاپ دسته‌ای / ذخیره PDF (
                  {formatToman(selectedPrintableOrders.length)} برگه)
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Configurable Font & Template Settings + Order Multi-Select */}
            <div className="lg:col-span-5 space-y-5">
              <form
                onSubmit={handleSaveTemplate}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <Sliders className="w-4 h-4 text-blue-600" />
                    <span>تنظیمات فونت و چیدمان قالب ({templateDraft.paperSize})</span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500">
                    {templateDraft.templateKey}
                  </span>
                </div>

                {/* Configurable Font Family */}
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    فونت قابل تغییر توسط مدیر (اعمال زنده روی برگه چاپ)
                  </label>
                  <select
                    value={templateDraft.fontFamily}
                    onChange={(e) =>
                      setTemplateDraft((prev) => ({
                        ...prev,
                        fontFamily: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                  >
                    {PRINT_FONT_OPTIONS.map((f) => (
                      <option key={f.code} value={f.code}>
                        {f.labelFa}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Font Sizes & Margin Sliders */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-slate-700">
                      فونت متن ({formatToman(templateDraft.baseFontSizePx)}px)
                    </label>
                    <input
                      type="range"
                      min={10}
                      max={16}
                      value={templateDraft.baseFontSizePx}
                      onChange={(e) =>
                        setTemplateDraft((prev) => ({
                          ...prev,
                          baseFontSizePx: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-blue-600"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-slate-700">
                      فونت تیتر ({formatToman(templateDraft.headingFontSizePx)}px)
                    </label>
                    <input
                      type="range"
                      min={14}
                      max={22}
                      value={templateDraft.headingFontSizePx}
                      onChange={(e) =>
                        setTemplateDraft((prev) => ({
                          ...prev,
                          headingFontSizePx: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-blue-600"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-slate-700">
                      حاشیه ({formatToman(templateDraft.marginMm)}mm)
                    </label>
                    <input
                      type="range"
                      min={4}
                      max={16}
                      value={templateDraft.marginMm}
                      onChange={(e) =>
                        setTemplateDraft((prev) => ({
                          ...prev,
                          marginMm: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-blue-600"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    عنوان فروشگاه در سرصفحه چاپ
                  </label>
                  <input
                    type="text"
                    value={templateDraft.storeTitleFa}
                    onChange={(e) =>
                      setTemplateDraft((prev) => ({
                        ...prev,
                        storeTitleFa: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-700">
                      تلفن فرستنده
                    </label>
                    <input
                      type="text"
                      value={templateDraft.senderPhone}
                      onChange={(e) =>
                        setTemplateDraft((prev) => ({
                          ...prev,
                          senderPhone: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-700">
                      کد پستی فرستنده
                    </label>
                    <input
                      type="text"
                      value={templateDraft.senderPostalCode}
                      onChange={(e) =>
                        setTemplateDraft((prev) => ({
                          ...prev,
                          senderPostalCode: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    نشانی کامل فرستنده
                  </label>
                  <input
                    type="text"
                    value={templateDraft.senderAddressFa}
                    onChange={(e) =>
                      setTemplateDraft((prev) => ({
                        ...prev,
                        senderAddressFa: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    یادداشت پاوریقی لیبل / فاکتور
                  </label>
                  <textarea
                    rows={2}
                    value={templateDraft.footerNoteFa}
                    onChange={(e) =>
                      setTemplateDraft((prev) => ({
                        ...prev,
                        footerNoteFa: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>

                {/* Visibility Toggles */}
                <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-700">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={templateDraft.showBarcode}
                      onChange={(e) =>
                        setTemplateDraft((prev) => ({
                          ...prev,
                          showBarcode: e.target.checked,
                        }))
                      }
                      className="accent-blue-600"
                    />
                    <span>نمایش بارکد سفارش</span>
                  </label>

                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={templateDraft.showSerialWarranty}
                      onChange={(e) =>
                        setTemplateDraft((prev) => ({
                          ...prev,
                          showSerialWarranty: e.target.checked,
                        }))
                      }
                      className="accent-blue-600"
                    />
                    <span>شماره سریال گارانتی</span>
                  </label>

                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={templateDraft.showOrderNote}
                      onChange={(e) =>
                        setTemplateDraft((prev) => ({
                          ...prev,
                          showOrderNote: e.target.checked,
                        }))
                      }
                      className="accent-blue-600"
                    />
                    <span>نمایش پاوریقی</span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-blue-600 disabled:opacity-50 transition-colors"
                >
                  <Save className="w-4 h-4" />
                  <span>ذخیره دائمی تنظیمات فونت و قالب در PostgreSQL</span>
                </button>
              </form>

              {/* Multi-Select Batch Orders List */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900">
                    انتخاب سفارش‌ها برای چاپ دسته‌ای
                  </span>
                  <span className="font-mono text-slate-500">
                    {formatToman(selectedOrderIds.length)} از{' '}
                    {formatToman(snapshot.orders.length)}
                  </span>
                </div>
                <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                  {snapshot.orders.map((ord) => {
                    const checked = selectedOrderIds.includes(ord.id);
                    return (
                      <button
                        key={ord.id}
                        type="button"
                        onClick={() => toggleOrderSelection(ord.id)}
                        className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-right text-xs transition-colors ${
                          checked ? 'bg-blue-50/50' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {checked ? (
                            <CheckSquare className="w-4 h-4 text-blue-600 shrink-0" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                          <div className="min-w-0">
                            <div className="font-mono font-semibold text-slate-900">
                              {ord.orderNumber} ·{' '}
                              {CARRIER_SHORT_FA[ord.shippingCarrier] ||
                                ord.shippingCarrier}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {ord.recipientNameFa || 'مشتری'} —{' '}
                              {ord.recipientCityFa || 'مشهد'}
                            </div>
                          </div>
                        </div>
                        <span className="font-mono text-[11px] text-slate-700 shrink-0 tabular-nums">
                          {formatToman(ord.totalAmountToman)} ت
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Column: Live Paper Sheet Preview Canvas */}
            <div className="lg:col-span-7 bg-slate-100 border border-slate-200 rounded-xl p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="font-bold text-slate-900">
                  پیش‌نمایش زنده برگه چاپی (
                  {printMode === 'A5_SHIPPING_LABEL'
                    ? 'لیبل پستی A5'
                    : 'فاکتور فروش A4'}
                  )
                </div>
                <div className="text-slate-600 font-mono">
                  فونت فعال: {templateDraft.fontFamily} ·{' '}
                  {templateDraft.baseFontSizePx}px ·{' '}
                  {formatToman(selectedPrintableOrders.length)} برگه آماده
                </div>
              </div>

              <div className="space-y-6">
                {selectedPrintableOrders.map((ord, idx) => (
                  <div key={ord.id} className="space-y-1.5">
                    <div className="text-[11px] font-mono text-slate-500 flex items-center justify-between">
                      <span>
                        برگه {formatToman(idx + 1)} از{' '}
                        {formatToman(selectedPrintableOrders.length)} —{' '}
                        {ord.orderNumber}
                      </span>
                      <span>
                        {printMode === 'A5_SHIPPING_LABEL'
                          ? '148 × 210 mm (A5)'
                          : '210 × 297 mm (A4)'}
                      </span>
                    </div>

                    {printMode === 'A5_SHIPPING_LABEL' ? (
                      <A5ShippingLabelSheet
                        order={ord}
                        template={templateDraft}
                        warehouseNameFa={
                          warehouseNameById[ord.warehouseId] ||
                          `انبار #${ord.warehouseId}`
                        }
                      />
                    ) : (
                      <A4SalesInvoiceSheet
                        order={ord}
                        template={templateDraft}
                        warehouseNameFa={
                          warehouseNameById[ord.warehouseId] ||
                          `انبار #${ord.warehouseId}`
                        }
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: DAILY PARCELS DISPATCH & LOW-STOCK REORDER ALERTS */}
      {activeTab === 'DAILY_PARCELS_STOCK' && (
        <div className="space-y-8">
          {/* Daily Parcels Queue */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <Truck className="w-4 h-4 text-blue-600" />
                  <span>صف مرسوله‌ها و بسته‌های آماده ارسال روزانه</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {(['ALL', 'MASHHAD_COURIER', 'TIPAX', 'POST'] as const).map(
                    (cCode) => (
                      <button
                        key={cCode}
                        type="button"
                        onClick={() => setCarrierFilter(cCode)}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          carrierFilter === cCode
                            ? 'bg-slate-900 text-white'
                            : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {cCode === 'ALL'
                          ? 'همه ناوگان‌ها'
                          : CARRIER_SHORT_FA[cCode]}
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* Bulk Actions */}
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={bulkTargetStatus}
                  onChange={(e) => setBulkTargetStatus(e.target.value)}
                  className="px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  <option value="PREPARING">وضعیت: در حال بسته‌بندی</option>
                  <option value="DISPATCHED">وضعیت: تحویل به ناوگان</option>
                  <option value="DELIVERED">وضعیت: تحویل نهایی مشتری</option>
                </select>
                <button
                  type="button"
                  disabled={busy || selectedOrderIds.length === 0}
                  onClick={handleBulkStatusUpdate}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    تغییر وضعیت گروهی ({formatToman(selectedOrderIds.length)})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleSwitchPrintMode('A5_SHIPPING_LABEL');
                    setActiveTab('BATCH_PRINT_A5_A4');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 whitespace-nowrap shrink-0"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>چاپ دسته‌ای لیبل A5</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDownloadExcel('DAILY_PARCELS')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap shrink-0"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>اکسل مانیفست بسته‌ها</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50/70 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3 w-10">انتخاب</th>
                    <th className="py-2.5 px-4 font-semibold">سفارش / انبار</th>
                    <th className="py-2.5 px-4 font-semibold">گیرنده و مقصد</th>
                    <th className="py-2.5 px-4 font-semibold">ناوگان و رهگیری</th>
                    <th className="py-2.5 px-4 font-semibold">وزن بسته</th>
                    <th className="py-2.5 px-4 font-semibold">وضعیت ارسال</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredParcels.map((ord) => {
                    const checked = selectedOrderIds.includes(ord.id);
                    const st = ORDER_STATUS_FA[ord.status] || {
                      label: ord.status,
                      tone: 'text-slate-700',
                    };
                    return (
                      <tr
                        key={ord.id}
                        className={
                          checked ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'
                        }
                      >
                        <td className="py-3 px-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleOrderSelection(ord.id)}
                            className="accent-blue-600 w-4 h-4 cursor-pointer"
                            aria-label={`انتخاب سفارش ${ord.orderNumber}`}
                          />
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-mono font-bold text-slate-900">
                            {ord.orderNumber}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            انبار #{ord.warehouseId} ·{' '}
                            {formatJalaliDate(ord.createdAt)}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">
                            {ord.recipientNameFa || 'مشتری'} (
                            {ord.recipientCityFa || 'مشهد'})
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {ord.recipientPhone || '—'} · کد پستی:{' '}
                            {ord.recipientPostalCode || '—'}
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-semibold text-slate-800">
                            {CARRIER_SHORT_FA[ord.shippingCarrier] ||
                              ord.shippingCarrier}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {ord.trackingCode || 'در انتظار صدور'}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-800 whitespace-nowrap">
                          {formatToman(ord.packageWeightGrams ?? 1850)} گرم
                        </td>
                        <td
                          className={`py-3 px-4 font-semibold whitespace-nowrap ${st.tone}`}
                        >
                          {st.label}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Low-Stock & Reorder Point Alert Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  گزارش هشدار کالاهای کم‌موجود و نزدیک به نقطه سفارش مجدد (به
                  تفکیک انبار)
                </h3>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDownloadExcel('LOW_STOCK')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>دانلود اکسل کالاهای رو به اتمام</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50/70 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">کد تنوع (SKU)</th>
                    <th className="py-2.5 px-4 font-semibold">کالا و تنوع</th>
                    <th className="py-2.5 px-4 font-semibold">انبار</th>
                    <th className="py-2.5 px-4 font-semibold">فیزیکی / رزرو</th>
                    <th className="py-2.5 px-4 font-semibold">قابل فروش</th>
                    <th className="py-2.5 px-4 font-semibold">نقطه سفارش</th>
                    <th className="py-2.5 px-4 font-semibold">وضعیت هشدار</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lowStockRows.map((row) => (
                    <tr key={row.stockId} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {row.sku}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">
                          {row.productTitleFa}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {row.variantFa}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                        {row.warehouseNameFa}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatToman(row.onHand)} / {formatToman(row.reserved)}
                      </td>
                      <td className="py-3 px-4 font-mono font-bold tabular-nums text-slate-900 whitespace-nowrap">
                        {formatToman(row.sellable)}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatToman(row.reorderPoint)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            row.isCritical ? 'text-red-700' : 'text-amber-700'
                          }`}
                        >
                          {row.isCritical
                            ? 'بحرانی — نیاز به شارژ فوری'
                            : 'هشدار — نزدیک به نقطه سفارش'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
