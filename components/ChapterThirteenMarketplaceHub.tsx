'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowLeftRight,
  CheckCircle2,
  FileSpreadsheet,
  Layers,
  Lock,
  PackageCheck,
  Plus,
  RefreshCw,
  Save,
  Scale,
  ShieldAlert,
  Store,
  Truck,
  Warehouse,
} from 'lucide-react';
import { formatJalaliDateTime, formatToman } from '../lib/jalali.ts';
import {
  computeChannelSellingPrice,
  evaluateSettlementReconciliation,
  FULFILLMENT_STATUS_LABELS_FA,
  type ChapterThirteenMarketplaceSnapshot,
  type ChannelPricingStrategy,
  type MarketplaceChannelCode,
  type MarketplaceChannelConfigRecord,
  type MarketplaceOrderFulfillmentStatus,
  type MarketplaceProductMappingRecord,
} from '../lib/marketplace/channel-sync-engine.ts';

interface ChapterThirteenMarketplaceHubProps {
  initialMarketplace: ChapterThirteenMarketplaceSnapshot | null;
}

type MarketplaceTabKey =
  | 'MAPPINGS_AND_PRICING'
  | 'STOCK_AND_LOGS'
  | 'MARKETPLACE_ORDERS'
  | 'SETTLEMENT_RECON';

const STAFF_OPERATORS = [
  { uid: 'STAFF-SUPER-01', labelFa: 'مدیرکل (SUPER_ADMIN) — دسترسی کامل' },
  {
    uid: 'STAFF-PRICE-01',
    labelFa: 'مدیر قیمت‌گذاری (PRICING_MANAGER) — نگاشت و همگام‌سازی',
  },
  {
    uid: 'STAFF-WH-TOOLS-01',
    labelFa: 'مدیر انبار (WAREHOUSE_MANAGER) — سفارش و موجودی',
  },
  {
    uid: 'STAFF-FIN-01',
    labelFa: 'کارشناس مالی (FINANCE_SPECIALIST) — تسویه و مغایرت‌گیری',
  },
  {
    uid: 'STAFF-SUPPORT-01',
    labelFa: 'کارشناس پشتیبانی (SUPPORT_RMA) — تست مسدودیت ۴۰۳',
  },
];

function triggerExcelDownload(fileName: string, excelXml: string) {
  const blob = new Blob([excelXml], {
    type: 'application/vnd.ms-excel;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

interface ChannelDraft {
  isActive: boolean;
  autoSyncEnabled: boolean;
  syncIntervalMinutes: number;
  commissionPercent: string;
  extraPackAndShipToman: string;
  safetyBufferUnits: string;
  roundingStepToman: number;
  floorMarginPercent: string;
}

function buildChannelDrafts(
  channels: MarketplaceChannelConfigRecord[]
): Record<MarketplaceChannelCode, ChannelDraft> {
  const result: Record<string, ChannelDraft> = {};
  for (const ch of channels) {
    result[ch.channelCode] = {
      isActive: ch.isActive,
      autoSyncEnabled: ch.autoSyncEnabled,
      syncIntervalMinutes: ch.syncIntervalMinutes,
      commissionPercent: String(ch.commissionPercentTenths / 10),
      extraPackAndShipToman: String(ch.extraPackAndShipToman),
      safetyBufferUnits: String(ch.safetyBufferUnits),
      roundingStepToman: ch.roundingStepToman,
      floorMarginPercent: String(ch.floorMarginPercent),
    };
  }
  return result as Record<MarketplaceChannelCode, ChannelDraft>;
}

export default function ChapterThirteenMarketplaceHub({
  initialMarketplace,
}: ChapterThirteenMarketplaceHubProps) {
  const [marketplace, setMarketplace] =
    useState<ChapterThirteenMarketplaceSnapshot | null>(initialMarketplace);
  const [activeTab, setActiveTab] =
    useState<MarketplaceTabKey>('MAPPINGS_AND_PRICING');
  const [actorUid, setActorUid] = useState<string>('STAFF-SUPER-01');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // پیش‌نویس تنظیمات کانال‌های دیجی‌کالا و باسلام
  const [channelDrafts, setChannelDrafts] = useState<
    Record<MarketplaceChannelCode, ChannelDraft>
  >(() => buildChannelDrafts(initialMarketplace?.channels ?? []));

  // فیلتر کانال در تب نگاشت
  const [mappingChannelFilter, setMappingChannelFilter] =
    useState<string>('ALL');

  // ویرایشگر نگاشت محصول انتخابی
  const firstMapping = initialMarketplace?.mappings[0];
  const [editMapChannel, setEditMapChannel] = useState<MarketplaceChannelCode>(
    firstMapping?.channelCode ?? 'DIGIKALA'
  );
  const [editMapVariantId, setEditMapVariantId] = useState<number>(
    firstMapping?.variantId ?? 1
  );
  const [editExternalId, setEditExternalId] = useState<string>(
    firstMapping?.externalListingId ?? 'DKPC-481029'
  );
  const [editSyncEnabled, setEditSyncEnabled] = useState<boolean>(
    firstMapping?.syncEnabled ?? true
  );
  const [editStrategy, setEditStrategy] = useState<ChannelPricingStrategy>(
    firstMapping?.pricingStrategy ?? 'AUTO_COMMISSION_GROSS_UP'
  );
  const [editManualPrice, setEditManualPrice] = useState<string>(
    String(firstMapping?.manualPriceToman ?? 0)
  );
  const [editCommissionOverride, setEditCommissionOverride] = useState<string>(
    firstMapping?.commissionOverrideTenths !== null &&
      firstMapping?.commissionOverrideTenths !== undefined
      ? String(firstMapping.commissionOverrideTenths / 10)
      : ''
  );

  // فرم شبیه‌ساز/دریافت سفارش جدید مارکت‌پلیس
  const [newOrderChannel, setNewOrderChannel] =
    useState<MarketplaceChannelCode>('DIGIKALA');
  const [newOrderCode, setNewOrderCode] = useState<string>('DK-9410955');
  const [newOrderVariantId, setNewOrderVariantId] = useState<number>(1);
  const [newOrderQty, setNewOrderQty] = useState<string>('1');
  const [newOrderCustomer, setNewOrderCustomer] =
    useState<string>('مهندس امیرحسین رضوانی');
  const [newOrderCity, setNewOrderCity] = useState<string>('تهران');

  // پیش‌نویس وضعیت ارسال و کد رهگیری سفارش‌ها
  const [orderTrackDrafts, setOrderTrackDrafts] = useState<
    Record<
      string,
      { status: MarketplaceOrderFulfillmentStatus; trackingCode: string }
    >
  >({});

  // فیلتر و فرم مغایرت‌گیری تسویه‌حساب
  const [settlementFilter, setSettlementFilter] = useState<string>('ALL');
  const [reconOrderCode, setReconOrderCode] = useState<string>(
    initialMarketplace?.orders[3]?.externalOrderCode ?? 'BSL-772159'
  );
  const [reconBatchCode, setReconBatchCode] =
    useState<string>('STL-BSL-1404-09B');
  const [reconPeriodFa, setReconPeriodFa] = useState<string>(
    'نیمه دوم آذر ۱۴۰۴'
  );
  const [reconActualComm, setReconActualComm] = useState<string>('248400');
  const [reconActualPenalty, setReconActualPenalty] = useState<string>('0');
  const [reconActualPaid, setReconActualPaid] = useState<string>('3801600');

  useEffect(() => {
    if (initialMarketplace) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/bff/marketplace', {
          cache: 'no-store',
          credentials: 'include',
        });
        const data = (await res.json()) as {
          ok?: boolean;
          marketplace?: ChapterThirteenMarketplaceSnapshot;
        };
        if (active && data.ok && data.marketplace) {
          setMarketplace(data.marketplace);
          setChannelDrafts(buildChannelDrafts(data.marketplace.channels));
        }
      } catch {
        // مدیریت بی‌سروصدای خطای بارگذاری اولیه
      }
    })();
    return () => {
      active = false;
    };
  }, [initialMarketplace]);

  const selectMappingForEdit = (m: MarketplaceProductMappingRecord) => {
    setEditMapChannel(m.channelCode);
    setEditMapVariantId(m.variantId);
    setEditExternalId(m.externalListingId);
    setEditSyncEnabled(m.syncEnabled);
    setEditStrategy(m.pricingStrategy);
    setEditManualPrice(
      String(
        m.manualPriceToman > 0
          ? m.manualPriceToman
          : m.recommendedFormulaPriceToman
      )
    );
    setEditCommissionOverride(
      m.commissionOverrideTenths !== null
        ? String(m.commissionOverrideTenths / 10)
        : ''
    );
  };

  const callMarketplaceBff = async (
    action: string,
    payload: Record<string, unknown> = {}
  ) => {
    setBusyAction(action);
    setFeedback(null);
    try {
      const res = await fetch('/api/bff/marketplace', {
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

      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        message?: string;
        marketplace?: ChapterThirteenMarketplaceSnapshot;
        fileName?: string;
        excelXml?: string;
      };

      if (!res.ok || !data.ok) {
        setFeedback({
          type: 'error',
          text: data.error || 'عملیات همگام‌سازی مارکت‌پلیس با خطا مواجه شد.',
        });
        return null;
      }

      if (data.marketplace) {
        setMarketplace(data.marketplace);
        setChannelDrafts(buildChannelDrafts(data.marketplace.channels));
      }

      if (data.message) {
        setFeedback({ type: 'success', text: data.message });
      }
      return data;
    } catch {
      setFeedback({
        type: 'error',
        text: 'خطا در ارتباط با سرویس همگام‌سازی دیجی‌کالا و باسلام.',
      });
      return null;
    } finally {
      setBusyAction(null);
    }
  };

  const handleRefresh = async () => {
    setBusyAction('REFRESH');
    setFeedback(null);
    try {
      const res = await fetch('/api/bff/marketplace', {
        cache: 'no-store',
        credentials: 'include',
      });
      const data = (await res.json()) as {
        ok?: boolean;
        marketplace?: ChapterThirteenMarketplaceSnapshot;
      };
      if (data.ok && data.marketplace) {
        setMarketplace(data.marketplace);
        setChannelDrafts(buildChannelDrafts(data.marketplace.channels));
        setFeedback({
          type: 'success',
          text: 'آخرین وضعیت نگاشت کالاها، موجودی یکپارچه و مغایرت‌گیری تسویه بارگذاری شد.',
        });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const filteredMappings = useMemo(() => {
    if (!marketplace) return [];
    if (mappingChannelFilter === 'ALL') return marketplace.mappings;
    return marketplace.mappings.filter(
      (m) => m.channelCode === mappingChannelFilter
    );
  }, [marketplace, mappingChannelFilter]);

  const filteredSettlements = useMemo(() => {
    if (!marketplace) return [];
    if (settlementFilter === 'ALL') return marketplace.settlements;
    return marketplace.settlements.filter(
      (s) => s.reconciliationStatus === settlementFilter
    );
  }, [marketplace, settlementFilter]);

  // پیش‌نمایش زنده فرمول قیمت جبران کمیسیون در ویرایشگر نگاشت
  const liveMappingPricePreview = useMemo(() => {
    if (!marketplace) return null;
    const ch = marketplace.channels.find(
      (c) => c.channelCode === editMapChannel
    );
    const stockRow = marketplace.unifiedStocks.find(
      (u) => u.variantId === editMapVariantId
    );
    if (!ch || !stockRow) return null;

    const commissionTenths =
      editCommissionOverride.trim() !== ''
        ? Math.round((Number(editCommissionOverride) || 0) * 10)
        : ch.commissionPercentTenths;

    return computeChannelSellingPrice({
      websitePriceToman: stockRow.websitePriceToman,
      replacementCostToman: stockRow.replacementCostToman,
      pricingStrategy: editStrategy,
      manualPriceToman: Number(editManualPrice) || 0,
      commissionPercentTenths: commissionTenths,
      extraPackAndShipToman: ch.extraPackAndShipToman,
      roundingStepToman: ch.roundingStepToman,
      floorMarginPercent: ch.floorMarginPercent,
    });
  }, [
    marketplace,
    editMapChannel,
    editMapVariantId,
    editStrategy,
    editManualPrice,
    editCommissionOverride,
  ]);

  // پیش‌نمایش زنده مغایرت‌گیری تسویه
  const liveReconPreview = useMemo(() => {
    if (!marketplace) return null;
    const targetOrder = marketplace.orders.find(
      (o) => o.externalOrderCode === reconOrderCode
    );
    if (!targetOrder) return null;
    return evaluateSettlementReconciliation({
      grossSaleToman: targetOrder.grossAmountToman,
      expectedCommissionToman: targetOrder.expectedCommissionToman,
      expectedShippingAndFeesToman: targetOrder.expectedShippingFeeToman,
      actualCommissionDeductedToman: Number(reconActualComm) || 0,
      actualPenaltyOrExtraFeeToman: Number(reconActualPenalty) || 0,
      actualPaidToman: Number(reconActualPaid) || 0,
      isSettled: true,
    });
  }, [
    marketplace,
    reconOrderCode,
    reconActualComm,
    reconActualPenalty,
    reconActualPaid,
  ]);

  const handleSaveChannelConfig = async (channelCode: MarketplaceChannelCode) => {
    const draft = channelDrafts[channelCode];
    if (!draft) return;
    await callMarketplaceBff('UPDATE_CHANNEL_CONFIG', {
      config: {
        channelCode,
        isActive: draft.isActive,
        autoSyncEnabled: draft.autoSyncEnabled,
        syncIntervalMinutes: draft.syncIntervalMinutes,
        commissionPercent: Number(draft.commissionPercent) || 0,
        extraPackAndShipToman: Number(draft.extraPackAndShipToman) || 0,
        safetyBufferUnits: Number(draft.safetyBufferUnits) || 0,
        roundingStepToman: draft.roundingStepToman,
        floorMarginPercent: Number(draft.floorMarginPercent) || 0,
      },
    });
  };

  const handleSaveProductMapping = async (e: React.FormEvent) => {
    e.preventDefault();
    await callMarketplaceBff('UPDATE_PRODUCT_MAPPING', {
      mapping: {
        channelCode: editMapChannel,
        variantId: editMapVariantId,
        externalListingId: editExternalId,
        syncEnabled: editSyncEnabled,
        pricingStrategy: editStrategy,
        manualPriceToman:
          editStrategy === 'MANUAL_CHANNEL_PRICE'
            ? Number(editManualPrice) || 0
            : 0,
        commissionOverridePercent:
          editCommissionOverride.trim() !== ''
            ? Number(editCommissionOverride)
            : null,
      },
    });
  };

  const handleIngestOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await callMarketplaceBff('INGEST_MARKETPLACE_ORDER', {
      order: {
        externalOrderCode: newOrderCode,
        channelCode: newOrderChannel,
        variantId: newOrderVariantId,
        quantity: Number(newOrderQty) || 1,
        customerNameFa: newOrderCustomer,
        destinationCityFa: newOrderCity,
      },
    });
    if (res) {
      const nextNum = 9410956 + Math.floor((Date.now() % 900) / 10);
      setNewOrderCode(
        newOrderChannel === 'DIGIKALA' ? `DK-${nextNum}` : `BSL-${nextNum}`
      );
    }
  };

  const handleReconcileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const order = marketplace?.orders.find(
      (o) => o.externalOrderCode === reconOrderCode
    );
    await callMarketplaceBff('RECONCILE_SETTLEMENT', {
      settlement: {
        settlementBatchCode: reconBatchCode,
        channelCode: order?.channelCode ?? 'BASALAM',
        externalOrderCode: reconOrderCode,
        jalaliPeriodFa: reconPeriodFa,
        actualCommissionDeductedToman: Number(reconActualComm) || 0,
        actualPenaltyOrExtraFeeToman: Number(reconActualPenalty) || 0,
        actualPaidToman: Number(reconActualPaid) || 0,
        isSettled: true,
      },
    });
  };

  const handleDownloadExcel = async (
    reportType: 'SETTLEMENT_RECONCILIATION' | 'CHANNEL_PRICE_STOCK_MATRIX'
  ) => {
    const res = await callMarketplaceBff('DOWNLOAD_MARKETPLACE_EXCEL', {
      reportType,
    });
    if (res?.fileName && res?.excelXml) {
      triggerExcelDownload(res.fileName, res.excelXml);
    }
  };

  if (!marketplace) {
    return (
      <section
        id="marketplace-sync"
        dir="rtl"
        className="rounded-xl border border-slate-200 bg-white p-6 text-right"
      >
        <div className="flex items-center gap-3 text-slate-600">
          <RefreshCw className="h-5 w-5 animate-spin text-blue-600" />
          <span className="text-sm font-medium">
            در حال بارگذاری هاب همگام‌سازی دوطرفه دیجی‌کالا و باسلام (فصل ۱۳)...
          </span>
        </div>
      </section>
    );
  }

  return (
    <section
      id="marketplace-sync"
      dir="rtl"
      className="rounded-xl border border-slate-200 bg-white text-slate-900"
    >
      {/* هدر اصلی و کنترل‌های همگام‌سازی و RBAC */}
      <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-5 sm:px-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-blue-700">
              <ArrowLeftRight className="h-4 w-4" />
              <span>فصل ۱۳ — همگام‌سازی دوطرفه مارکت‌پلیس‌های دیجی‌کالا و باسلام</span>
            </div>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              مدیریت یکپارچه قیمت کانال، موجودی با بافر ایمنی، سفارش‌ها و مغایرت‌گیری تسویه
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              فرمول جبران خودکار کمیسیون + قیمت دستی اختیاری، تجمیع انبارهای مشهد و تهران منهای بافر ایمنی، کسر اتمیک سفارش‌های ورودی و تطابق مالی تسویه‌حساب‌ها.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                callMarketplaceBff('RUN_CHANNEL_SYNC', { channelCode: 'ALL' })
              }
              disabled={busyAction !== null}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  busyAction === 'RUN_CHANNEL_SYNC' ? 'animate-spin' : ''
                }`}
              />
              <span>همگام‌سازی دوطرفه دیجی‌کالا و باسلام</span>
            </button>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  busyAction === 'REFRESH' ? 'animate-spin' : ''
                }`}
              />
              <span>بروزرسانی</span>
            </button>
          </div>
        </div>

        {/* نوار انتخابگر RBAC و خلاصه وضعیت متادیتای غیرکپسولی */}
        <div className="mt-4 flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <Lock className="h-3.5 w-3.5 text-slate-500" />
            <span className="font-medium text-slate-700">اپراتور فعال (RBAC):</span>
            <select
              value={actorUid}
              onChange={(e) => setActorUid(e.target.value)}
              aria-label="انتخاب اپراتور مارکت‌پلیس"
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              {STAFF_OPERATORS.map((op) => (
                <option key={op.uid} value={op.uid}>
                  {op.labelFa}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>
              نگاشت فعال:{' '}
              <strong className="font-mono text-slate-800">
                {marketplace.mappings.filter((m) => m.syncEnabled).length}
              </strong>{' '}
              از {marketplace.mappings.length}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              سفارش‌های مارکت‌پلیس:{' '}
              <strong className="font-mono text-slate-800">
                {marketplace.orders.length}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              مغایرت تسویه:{' '}
              <strong
                className={`font-mono ${
                  marketplace.reconciliationSummary.discrepancyCount > 0
                    ? 'text-red-700'
                    : 'text-emerald-700'
                }`}
              >
                {marketplace.reconciliationSummary.discrepancyCount} مورد
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* بنر بازخورد عملیات */}
      {feedback && (
        <div
          className={`mx-5 mt-4 flex items-start gap-2.5 rounded-lg border px-4 py-3 text-sm sm:mx-6 ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* نوار ۴ تب عملیاتی فصل ۱۳ */}
      <div className="border-b border-slate-200 px-5 pt-3 sm:px-6">
        <div className="flex flex-wrap gap-1">
          {[
            {
              key: 'MAPPINGS_AND_PRICING' as MarketplaceTabKey,
              label: 'نگاشت کالا و فرمول قیمت کانال‌ها',
              icon: Store,
            },
            {
              key: 'STOCK_AND_LOGS' as MarketplaceTabKey,
              label: 'موجودی یکپارچه انبارها و لاگ همگام‌سازی',
              icon: Warehouse,
            },
            {
              key: 'MARKETPLACE_ORDERS' as MarketplaceTabKey,
              label: 'سفارش‌های دیجی‌کالا و باسلام',
              icon: Truck,
            },
            {
              key: 'SETTLEMENT_RECON' as MarketplaceTabKey,
              label: 'مغایرت‌گیری تسویه و اکسل RTL',
              icon: Scale,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-xs font-semibold transition sm:text-sm ${
                  active
                    ? 'border-blue-600 text-blue-700'
                    : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* بدنه تب‌ها */}
      <div className="p-5 sm:p-6">
        {/* ================= تب ۱: نگاشت کالا و فرمول قیمت کانال‌ها ================= */}
        {activeTab === 'MAPPINGS_AND_PRICING' && (
          <div className="space-y-6">
            {/* پنل تنظیمات کانال دیجی‌کالا و باسلام */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {marketplace.channels.map((ch) => {
                const draft = channelDrafts[ch.channelCode];
                if (!draft) return null;
                return (
                  <div
                    key={ch.channelCode}
                    className="rounded-lg border border-slate-200 bg-slate-50/60 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          {ch.titleFa}
                        </h3>
                        <div className="mt-0.5 text-xs text-slate-500">
                          آخرین همگام‌سازی:{' '}
                          <span className="font-mono text-slate-700">
                            {formatJalaliDateTime(ch.lastSyncAt)}
                          </span>{' '}
                          · حالت اتصال:{' '}
                          <span className="font-medium text-slate-700">
                            {ch.liveApiConfigured
                              ? 'API واقعی متصل'
                              : 'حالت شبیه‌ساز امن پیش‌نمایش'}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          callMarketplaceBff('RUN_CHANNEL_SYNC', {
                            channelCode: ch.channelCode,
                          })
                        }
                        disabled={busyAction !== null}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
                      >
                        <RefreshCw className="h-3.5 w-3.5 text-blue-600" />
                        <span>سینک این کانال</span>
                      </button>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600">
                          کمیسیون پیش‌فرض (%)
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min={0}
                          max={40}
                          value={draft.commissionPercent}
                          onChange={(e) =>
                            setChannelDrafts((prev) => ({
                              ...prev,
                              [ch.channelCode]: {
                                ...draft,
                                commissionPercent: e.target.value,
                              },
                            }))
                          }
                          className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-600">
                          هزینه بسته‌بندی/حمل (تومان)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={draft.extraPackAndShipToman}
                          onChange={(e) =>
                            setChannelDrafts((prev) => ({
                              ...prev,
                              [ch.channelCode]: {
                                ...draft,
                                extraPackAndShipToman: e.target.value,
                              },
                            }))
                          }
                          className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-600">
                          بافر ایمنی ضد بیش‌فروشی (عدد)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={50}
                          value={draft.safetyBufferUnits}
                          onChange={(e) =>
                            setChannelDrafts((prev) => ({
                              ...prev,
                              [ch.channelCode]: {
                                ...draft,
                                safetyBufferUnits: e.target.value,
                              },
                            }))
                          }
                          className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-600">
                          گام رندسازی قیمت
                        </label>
                        <select
                          value={draft.roundingStepToman}
                          onChange={(e) =>
                            setChannelDrafts((prev) => ({
                              ...prev,
                              [ch.channelCode]: {
                                ...draft,
                                roundingStepToman: Number(e.target.value),
                              },
                            }))
                          }
                          className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs tabular-nums"
                        >
                          <option value={1000}>۱,۰۰۰ تومان</option>
                          <option value={10000}>۱۰,۰۰۰ تومان</option>
                          <option value={50000}>۵۰,۰۰۰ تومان</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-600">
                          کف حاشیه سود (%)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={draft.floorMarginPercent}
                          onChange={(e) =>
                            setChannelDrafts((prev) => ({
                              ...prev,
                              [ch.channelCode]: {
                                ...draft,
                                floorMarginPercent: e.target.value,
                              },
                            }))
                          }
                          className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
                        />
                      </div>

                      <div className="flex items-end">
                        <button
                          type="button"
                          onClick={() =>
                            handleSaveChannelConfig(ch.channelCode)
                          }
                          disabled={busyAction !== null}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                        >
                          <Save className="h-3.5 w-3.5" />
                          <span>ذخیره تنظیمات</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* جدول ماتریس نگاشت + فرم ویرایشگر نگاشت */}
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
              <div className="overflow-hidden rounded-lg border border-slate-200 xl:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
                  <h3 className="text-sm font-bold text-slate-900">
                    ماتریس نگاشت انتخابی محصولات و قیمت کانال‌ها
                  </h3>
                  <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-0.5 text-xs">
                    {[
                      { id: 'ALL', label: 'همه' },
                      { id: 'DIGIKALA', label: 'دیجی‌کالا' },
                      { id: 'BASALAM', label: 'باسلام' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setMappingChannelFilter(opt.id)}
                        className={`rounded-md px-2.5 py-1 font-semibold transition ${
                          mappingChannelFilter === opt.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5 font-semibold">کانال / شناسه</th>
                        <th className="px-3 py-2.5 font-semibold">کالا / SKU</th>
                        <th className="px-3 py-2.5 font-semibold">استراتژی قیمت</th>
                        <th className="px-3 py-2.5 font-semibold">قیمت کانال</th>
                        <th className="px-3 py-2.5 font-semibold">موجودی ارسالی</th>
                        <th className="px-3 py-2.5 font-semibold">ویرایش</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredMappings.map((m) => {
                        const isSelected =
                          m.channelCode === editMapChannel &&
                          m.variantId === editMapVariantId;
                        return (
                          <tr
                            key={`${m.channelCode}-${m.variantId}`}
                            className={isSelected ? 'bg-blue-50/50' : 'bg-white'}
                          >
                            <td className="px-3 py-2.5">
                              <div className="font-semibold text-slate-900">
                                {m.channelCode === 'DIGIKALA'
                                  ? 'دیجی‌کالا'
                                  : 'باسلام'}
                              </div>
                              <div className="font-mono text-[11px] text-slate-500">
                                {m.externalListingId}
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="font-medium text-slate-900">
                                {m.titleFa}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                <span className="font-mono">{m.sku}</span> · سایت:{' '}
                                {formatToman(m.websitePriceToman)}
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              {!m.syncEnabled ? (
                                <span className="font-medium text-slate-400">
                                  نگاشت غیرفعال
                                </span>
                              ) : m.pricingStrategy ===
                                'MANUAL_CHANNEL_PRICE' ? (
                                <div>
                                  <div className="font-semibold text-slate-800">
                                    قیمت دستی کانال
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    کمیسیون {m.effectiveCommissionPercent}%
                                  </div>
                                </div>
                              ) : (
                                <div>
                                  <div className="font-semibold text-blue-700">
                                    جبران کمیسیون ({m.effectiveCommissionPercent}%)
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    محاسبه خودکار Gross-Up
                                  </div>
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="font-mono font-bold tabular-nums text-slate-900">
                                {m.syncEnabled
                                  ? formatToman(m.publishedPriceToman)
                                  : '—'}
                              </div>
                              {m.syncEnabled && m.floorGuardTriggered && (
                                <div className="text-[10px] font-semibold text-amber-700">
                                  هشدار کف سود ({formatToman(m.floorPriceToman)})
                                </div>
                              )}
                            </td>
                            <td className="px-3 py-2.5 font-mono tabular-nums">
                              {m.syncEnabled ? (
                                <div>
                                  <span className="font-bold text-emerald-700">
                                    {m.publishedStock} عدد
                                  </span>
                                  <div className="text-[10px] text-slate-500">
                                    {m.mergedSellable} − بافر {m.safetyBufferApplied}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-slate-400">۰</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              <button
                                type="button"
                                onClick={() => selectMappingForEdit(m)}
                                className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition ${
                                  isSelected
                                    ? 'border-blue-600 bg-blue-600 text-white'
                                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                تنظیم
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* فرم ویرایشگر نگاشت کالا و استراتژی قیمت کانال */}
              <form
                onSubmit={handleSaveProductMapping}
                className="rounded-lg border border-slate-200 bg-white p-4 xl:col-span-5"
              >
                <h3 className="text-sm font-bold text-slate-900">
                  ویرایش نگاشت و فرمول قیمت کالای انتخابی
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  شناسه مارکت‌پلیس، فعال/غیرفعال‌سازی نگاشت انتخابی و حالت قیمت کانال را تنظیم کنید.
                </p>

                <div className="mt-3 space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        کانال مقصد
                      </label>
                      <select
                        value={editMapChannel}
                        onChange={(e) =>
                          setEditMapChannel(
                            e.target.value === 'BASALAM'
                              ? 'BASALAM'
                              : 'DIGIKALA'
                          )
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
                      >
                        <option value="DIGIKALA">دیجی‌کالا (DKPC)</option>
                        <option value="BASALAM">باسلام (Vendor)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        شناسه کالا در مارکت‌پلیس
                      </label>
                      <input
                        type="text"
                        required
                        value={editExternalId}
                        onChange={(e) => setEditExternalId(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      انتخاب محصول فروشگاه
                    </label>
                    <select
                      value={editMapVariantId}
                      onChange={(e) => {
                        const vid = Number(e.target.value);
                        setEditMapVariantId(vid);
                        const existing = marketplace.mappings.find(
                          (x) =>
                            x.channelCode === editMapChannel &&
                            x.variantId === vid
                        );
                        if (existing) selectMappingForEdit(existing);
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
                    >
                      {marketplace.unifiedStocks.map((u) => (
                        <option key={u.variantId} value={u.variantId}>
                          {u.titleFa} ({u.sku})
                        </option>
                      ))}
                    </select>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800">
                    <input
                      type="checkbox"
                      checked={editSyncEnabled}
                      onChange={(e) => setEditSyncEnabled(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600"
                    />
                    <span>همگام‌سازی قیمت و موجودی این کالا در این کانال فعال باشد</span>
                  </label>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setEditStrategy('AUTO_COMMISSION_GROSS_UP')}
                      className={`rounded-lg border px-3 py-2 text-right text-xs transition ${
                        editStrategy === 'AUTO_COMMISSION_GROSS_UP'
                          ? 'border-blue-600 bg-blue-600 font-bold text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div>جبران خودکار کمیسیون</div>
                      <div
                        className={`mt-0.5 text-[11px] font-normal ${
                          editStrategy === 'AUTO_COMMISSION_GROSS_UP'
                            ? 'text-blue-100'
                            : 'text-slate-500'
                        }`}
                      >
                        فرمول Gross-Up + رندسازی
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setEditStrategy('MANUAL_CHANNEL_PRICE')}
                      className={`rounded-lg border px-3 py-2 text-right text-xs transition ${
                        editStrategy === 'MANUAL_CHANNEL_PRICE'
                          ? 'border-slate-900 bg-slate-900 font-bold text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div>قیمت دستی اختصاصی کانال</div>
                      <div
                        className={`mt-0.5 text-[11px] font-normal ${
                          editStrategy === 'MANUAL_CHANNEL_PRICE'
                            ? 'text-slate-200'
                            : 'text-slate-500'
                        }`}
                      >
                        مبلغ ثابت انتخابی ادمین
                      </div>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        قیمت دستی کانال (تومان)
                      </label>
                      <input
                        type="number"
                        min={0}
                        disabled={editStrategy !== 'MANUAL_CHANNEL_PRICE'}
                        value={
                          editStrategy === 'MANUAL_CHANNEL_PRICE'
                            ? editManualPrice
                            : '0'
                        }
                        onChange={(e) => setEditManualPrice(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums disabled:bg-slate-100 disabled:text-slate-400"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        کمیسیون اختصاصی دسته (%) — اختیاری
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        max={40}
                        placeholder="پیش‌فرض کانال"
                        value={editCommissionOverride}
                        onChange={(e) =>
                          setEditCommissionOverride(e.target.value)
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums"
                      />
                    </div>
                  </div>

                  {liveMappingPricePreview && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600">
                          پیش‌نمایش قیمت انتشار در کانال:
                        </span>
                        <span className="font-mono text-base font-bold tabular-nums text-slate-900">
                          {formatToman(
                            liveMappingPricePreview.finalChannelPriceToman
                          )}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                        <span>
                          قیمت پیشنهادی Gross-Up (
                          {liveMappingPricePreview.effectiveCommissionPercent}%):{' '}
                          {formatToman(
                            liveMappingPricePreview.recommendedFormulaPriceToman
                          )}
                        </span>
                        <span>
                          کف سود مجاز:{' '}
                          {formatToman(liveMappingPricePreview.floorPriceToman)}
                        </span>
                      </div>
                      {liveMappingPricePreview.floorGuardTriggered && (
                        <div className="mt-1.5 font-semibold text-amber-800">
                          هشدار کف سود: قیمت از خط قرمز حاشیه سود جایگزینی پایین‌تر است.
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busyAction !== null}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    <Save className="h-4 w-4" />
                    <span>ذخیره و به‌روزرسانی نگاشت کالا</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ================= تب ۲: موجودی یکپارچه انبارها و لاگ همگام‌سازی ================= */}
        {activeTab === 'STOCK_AND_LOGS' && (
          <div className="space-y-6">
            <div className="overflow-hidden rounded-lg border border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    محاسبه موجودی یکپارچه انبارهای مجاز با بافر ایمنی ضد بیش‌فروشی
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    فرمول انتشار هر کانال: مجموع (موجودی فیزیکی − رزرو سبد خرید) در انبارهای تجمیع‌شده منهای بافر ایمنی اختصاصی کانال.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleDownloadExcel('CHANNEL_PRICE_STOCK_MATRIX')
                  }
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  <ArrowDownToLine className="h-3.5 w-3.5" />
                  <span>دانلود اکسل ماتریس موجودی</span>
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">کالا / SKU</th>
                      <th className="px-3 py-2.5 font-semibold">
                        تفکیک موجودی انبارهای تجمیع‌شده
                      </th>
                      <th className="px-3 py-2.5 font-semibold">
                        جمع قابل فروش (Sellable)
                      </th>
                      <th className="px-3 py-2.5 font-semibold">
                        انتشار در دیجی‌کالا
                      </th>
                      <th className="px-3 py-2.5 font-semibold">
                        انتشار در باسلام
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {marketplace.unifiedStocks.map((u) => (
                      <tr key={u.variantId}>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-slate-900">
                            {u.titleFa}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {u.sku}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="space-y-1">
                            {u.warehouses.map((w) => (
                              <div
                                key={w.warehouseId}
                                className="text-[11px] text-slate-700"
                              >
                                {w.warehouseNameFa}:{' '}
                                <span className="font-mono font-semibold">
                                  {w.onHand}
                                </span>{' '}
                                فیزیکی ·{' '}
                                <span className="font-mono text-amber-700">
                                  {w.reserved}
                                </span>{' '}
                                رزرو · قابل فروش:{' '}
                                <strong className="font-mono text-slate-900">
                                  {w.sellable}
                                </strong>
                              </div>
                            ))}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-sm font-bold tabular-nums text-slate-900">
                          {u.mergedSellableTotal} عدد
                        </td>
                        <td className="px-3 py-2.5 font-mono text-sm font-bold tabular-nums text-blue-700">
                          {u.digikalaPublishableStock} عدد
                        </td>
                        <td className="px-3 py-2.5 font-mono text-sm font-bold tabular-nums text-emerald-700">
                          {u.basalamPublishableStock} عدد
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* جدول لاگ عملیات همگام‌سازی دوطرفه */}
            <div className="overflow-hidden rounded-lg border border-slate-200">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
                <h3 className="text-sm font-bold text-slate-900">
                  تاریخچه همگام‌سازی دوطرفه (قیمت، موجودی، سفارش و تسویه)
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">کد / زمان شمسی</th>
                      <th className="px-3 py-2.5 font-semibold">کانال و جهت</th>
                      <th className="px-3 py-2.5 font-semibold">تعداد اقلام</th>
                      <th className="px-3 py-2.5 font-semibold">وضعیت</th>
                      <th className="px-3 py-2.5 font-semibold">شرح رویداد</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {marketplace.syncLogs.map((log) => (
                      <tr key={log.syncCode}>
                        <td className="px-3 py-2.5">
                          <div className="font-mono font-bold text-slate-900">
                            {log.syncCode}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {formatJalaliDateTime(log.createdAt)}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-medium text-slate-800">
                            {log.channelCode === 'DIGIKALA'
                              ? 'دیجی‌کالا'
                              : 'باسلام'}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {log.direction === 'OUTBOUND_PRICE_STOCK'
                              ? 'ارسال قیمت و موجودی'
                              : log.direction === 'INBOUND_ORDER'
                                ? 'دریافت سفارش و کسر انبار'
                                : 'مغایرت‌گیری تسویه'}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono font-semibold tabular-nums">
                          {log.affectedCount}
                        </td>
                        <td className="px-3 py-2.5">
                          {log.status === 'SUCCESS' ? (
                            <span className="font-semibold text-emerald-700">
                              موفق
                            </span>
                          ) : log.status === 'PARTIAL' ? (
                            <span className="font-semibold text-amber-700">
                              همراه با هشدار
                            </span>
                          ) : (
                            <span className="font-semibold text-red-700">
                              ناموفق
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">
                          {log.summaryFa}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================= تب ۳: سفارش‌های دیجی‌کالا و باسلام ================= */}
        {activeTab === 'MARKETPLACE_ORDERS' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
              {/* فرم دریافت سفارش جدید (تست کسر اتمیک + کلید یکتایی) */}
              <form
                onSubmit={handleIngestOrder}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 xl:col-span-4"
              >
                <div className="flex items-center gap-2">
                  <PackageCheck className="h-4 w-4 text-blue-600" />
                  <h3 className="text-sm font-bold text-slate-900">
                    دریافت سفارش جدید مارکت‌پلیس (کسر اتمیک انبار)
                  </h3>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  پس از ورود سفارش با شماره یکتا، موجودی از انبار دارای اولویت کسر شده و عدد جدید هر دو کانال دیجی‌کالا و باسلام بلافاصله بازمحاسبه می‌شود.
                </p>

                <div className="mt-3 space-y-3">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        کانال مبدا
                      </label>
                      <select
                        value={newOrderChannel}
                        onChange={(e) => {
                          const ch =
                            e.target.value === 'BASALAM'
                              ? 'BASALAM'
                              : 'DIGIKALA';
                          setNewOrderChannel(ch);
                          setNewOrderCode(
                            ch === 'DIGIKALA' ? 'DK-9410955' : 'BSL-772205'
                          );
                        }}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium"
                      >
                        <option value="DIGIKALA">دیجی‌کالا</option>
                        <option value="BASALAM">باسلام</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        شماره سفارش یکتا
                      </label>
                      <input
                        type="text"
                        required
                        value={newOrderCode}
                        onChange={(e) => setNewOrderCode(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      کالای سفارش‌شده
                    </label>
                    <select
                      value={newOrderVariantId}
                      onChange={(e) =>
                        setNewOrderVariantId(Number(e.target.value))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium"
                    >
                      {marketplace.unifiedStocks.map((u) => (
                        <option key={u.variantId} value={u.variantId}>
                          {u.titleFa} (موجودی: {u.mergedSellableTotal})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        تعداد
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={newOrderQty}
                        onChange={(e) => setNewOrderQty(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs tabular-nums"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        شهر مقصد
                      </label>
                      <input
                        type="text"
                        required
                        value={newOrderCity}
                        onChange={(e) => setNewOrderCity(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      نام خریدار
                    </label>
                    <input
                      type="text"
                      required
                      value={newOrderCustomer}
                      onChange={(e) => setNewOrderCustomer(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busyAction !== null}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" />
                    <span>دریافت سفارش و کسر اتمیک موجودی</span>
                  </button>
                </div>
              </form>

              {/* جدول سفارش‌های دریافت‌شده مارکت‌پلیس */}
              <div className="overflow-hidden rounded-lg border border-slate-200 xl:col-span-8">
                <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
                  <h3 className="text-sm font-bold text-slate-900">
                    سفارش‌های تجمیع‌شده دیجی‌کالا و باسلام
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5 font-semibold">سفارش / کانال</th>
                        <th className="px-3 py-2.5 font-semibold">کالا و انبار کسرشده</th>
                        <th className="px-3 py-2.5 font-semibold">مبلغ فروش</th>
                        <th className="px-3 py-2.5 font-semibold">وضعیت و کد رهگیری</th>
                        <th className="px-3 py-2.5 font-semibold">ثبت</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {marketplace.orders.map((ord) => {
                        const draft = orderTrackDrafts[ord.externalOrderCode] ?? {
                          status: ord.fulfillmentStatus,
                          trackingCode: ord.trackingCode,
                        };
                        return (
                          <tr key={ord.externalOrderCode}>
                            <td className="px-3 py-2.5">
                              <div className="font-mono font-bold text-slate-900">
                                {ord.externalOrderCode}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {ord.channelCode === 'DIGIKALA'
                                  ? 'دیجی‌کالا'
                                  : 'باسلام'}{' '}
                                · {ord.internalOrderNumber}
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="font-medium text-slate-900">
                                {ord.productTitleFa} ({ord.quantity} عدد)
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {ord.warehouseNameFa} · {ord.customerNameFa} (
                                {ord.destinationCityFa})
                              </div>
                            </td>
                            <td className="px-3 py-2.5 font-mono font-bold tabular-nums text-slate-900">
                              {formatToman(ord.grossAmountToman)}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex flex-col gap-1.5">
                                <select
                                  value={draft.status}
                                  onChange={(e) =>
                                    setOrderTrackDrafts((prev) => ({
                                      ...prev,
                                      [ord.externalOrderCode]: {
                                        ...draft,
                                        status: e.target
                                          .value as MarketplaceOrderFulfillmentStatus,
                                      },
                                    }))
                                  }
                                  className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                                >
                                  {(
                                    Object.keys(
                                      FULFILLMENT_STATUS_LABELS_FA
                                    ) as MarketplaceOrderFulfillmentStatus[]
                                  ).map((st) => (
                                    <option key={st} value={st}>
                                      {FULFILLMENT_STATUS_LABELS_FA[st]}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="text"
                                  placeholder="کد رهگیری پستی/تیپاکس"
                                  value={draft.trackingCode}
                                  onChange={(e) =>
                                    setOrderTrackDrafts((prev) => ({
                                      ...prev,
                                      [ord.externalOrderCode]: {
                                        ...draft,
                                        trackingCode: e.target.value,
                                      },
                                    }))
                                  }
                                  className="rounded border border-slate-300 px-2 py-1 font-mono text-[11px]"
                                />
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              <button
                                type="button"
                                onClick={() =>
                                  callMarketplaceBff('UPDATE_ORDER_FULFILLMENT', {
                                    fulfillment: {
                                      externalOrderCode: ord.externalOrderCode,
                                      fulfillmentStatus: draft.status,
                                      trackingCode: draft.trackingCode,
                                    },
                                  })
                                }
                                disabled={busyAction !== null}
                                className="rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                              >
                                ذخیره
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= تب ۴: مغایرت‌گیری تسویه‌حساب و اکسل RTL ================= */}
        {activeTab === 'SETTLEMENT_RECON' && (
          <div className="space-y-6">
            {/* ۴ شاخص مالی تسویه‌حساب */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-lg border border-slate-200 bg-white p-4">
                <div className="text-xs text-slate-500">
                  مجموع فروش ناخالص مارکت‌پلیس‌ها (
                  {marketplace.reconciliationSummary.totalItems} سند)
                </div>
                <div className="mt-2 font-mono text-lg font-bold tabular-nums text-slate-900">
                  {formatToman(
                    marketplace.reconciliationSummary.totalGrossSaleToman
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-4">
                <div className="text-xs text-slate-500">
                  واریز خالص مورد انتظار (پس از کمیسیون)
                </div>
                <div className="mt-2 font-mono text-lg font-bold tabular-nums text-blue-700">
                  {formatToman(
                    marketplace.reconciliationSummary
                      .totalExpectedNetPayoutToman
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-4">
                <div className="text-xs text-slate-500">
                  مجموع واریز واقعی تسویه‌شده
                </div>
                <div className="mt-2 font-mono text-lg font-bold tabular-nums text-emerald-700">
                  {formatToman(
                    marketplace.reconciliationSummary.totalActualPaidToman
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-red-200 bg-red-50/50 p-4">
                <div className="flex items-center justify-between text-xs font-semibold text-red-900">
                  <span>اختلاف / مغایرت مالی کشف‌شده</span>
                  <AlertTriangle className="h-4 w-4 text-red-600" />
                </div>
                <div className="mt-2 font-mono text-lg font-bold tabular-nums text-red-700">
                  {formatToman(
                    marketplace.reconciliationSummary.totalDiscrepancyToman
                  )}
                </div>
                <div className="mt-1 text-xs text-red-800">
                  {marketplace.reconciliationSummary.discrepancyCount} مغایرت ·{' '}
                  {marketplace.reconciliationSummary.matchedCount} تطابق کامل ·{' '}
                  {marketplace.reconciliationSummary.pendingCount} در انتظار
                </div>
              </div>
            </div>

            {/* جدول مغایرت‌گیری + فرم ثبت تسویه */}
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
              <div className="overflow-hidden rounded-lg border border-slate-200 xl:col-span-8">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
                  <h3 className="text-sm font-bold text-slate-900">
                    جدول مغایرت‌گیری تسویه‌حساب دوره‌ای دیجی‌کالا و باسلام
                  </h3>
                  <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-0.5 text-xs">
                    {[
                      { id: 'ALL', label: 'همه' },
                      { id: 'DISCREPANCY_DETECTED', label: 'مغایرت‌دار' },
                      { id: 'MATCHED', label: 'تطابق کامل' },
                      { id: 'PENDING_PAYOUT', label: 'در انتظار' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSettlementFilter(opt.id)}
                        className={`rounded-md px-2.5 py-1 font-semibold transition ${
                          settlementFilter === opt.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50/70 text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5 font-semibold">سفارش / دوره</th>
                        <th className="px-3 py-2.5 font-semibold">خالص مورد انتظار</th>
                        <th className="px-3 py-2.5 font-semibold">واریز واقعی</th>
                        <th className="px-3 py-2.5 font-semibold">اختلاف مالی</th>
                        <th className="px-3 py-2.5 font-semibold">وضعیت و تحلیل</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredSettlements.map((s) => (
                        <tr
                          key={`${s.settlementBatchCode}-${s.externalOrderCode}`}
                          className={
                            s.reconciliationStatus === 'DISCREPANCY_DETECTED'
                              ? 'bg-red-50/40'
                              : 'bg-white'
                          }
                        >
                          <td className="px-3 py-2.5">
                            <div className="font-mono font-bold text-slate-900">
                              {s.externalOrderCode}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {s.channelCode === 'DIGIKALA'
                                ? 'دیجی‌کالا'
                                : 'باسلام'}{' '}
                              · {s.jalaliPeriodFa}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 font-mono tabular-nums text-slate-800">
                            {formatToman(s.expectedNetPayoutToman)}
                          </td>
                          <td className="px-3 py-2.5 font-mono tabular-nums text-slate-900">
                            {s.reconciliationStatus === 'PENDING_PAYOUT'
                              ? '—'
                              : formatToman(s.actualPaidToman)}
                          </td>
                          <td
                            className={`px-3 py-2.5 font-mono font-bold tabular-nums ${
                              s.discrepancyToman < 0
                                ? 'text-red-700'
                                : s.discrepancyToman > 0
                                  ? 'text-amber-700'
                                  : 'text-emerald-700'
                            }`}
                          >
                            {s.reconciliationStatus === 'PENDING_PAYOUT'
                              ? '۰'
                              : formatToman(s.discrepancyToman)}
                          </td>
                          <td className="px-3 py-2.5">
                            {s.reconciliationStatus ===
                            'DISCREPANCY_DETECTED' ? (
                              <span className="font-semibold text-red-700">
                                {s.discrepancyNoteFa}
                              </span>
                            ) : s.reconciliationStatus === 'MATCHED' ? (
                              <span className="font-semibold text-emerald-700">
                                تطابق کامل با دفتر داخلی
                              </span>
                            ) : (
                              <span className="font-medium text-amber-700">
                                در انتظار واریز تسویه
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* فرم ثبت واریزی و مغایرت‌گیری تسویه */}
              <form
                onSubmit={handleReconcileSubmit}
                className="rounded-lg border border-slate-200 bg-white p-4 xl:col-span-4"
              >
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="h-4 w-4 text-blue-600" />
                  <h3 className="text-sm font-bold text-slate-900">
                    ثبت سند تسویه و بررسی مغایرت
                  </h3>
                </div>

                <div className="mt-3 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      انتخاب سفارش مارکت‌پلیس
                    </label>
                    <select
                      value={reconOrderCode}
                      onChange={(e) => {
                        const code = e.target.value;
                        setReconOrderCode(code);
                        const ord = marketplace.orders.find(
                          (o) => o.externalOrderCode === code
                        );
                        if (ord) {
                          setReconActualComm(
                            String(ord.expectedCommissionToman)
                          );
                          setReconActualPenalty('0');
                          setReconActualPaid(
                            String(
                              ord.grossAmountToman -
                                ord.expectedCommissionToman -
                                ord.expectedShippingFeeToman
                            )
                          );
                        }
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
                    >
                      {marketplace.orders.map((o) => (
                        <option
                          key={o.externalOrderCode}
                          value={o.externalOrderCode}
                        >
                          {o.externalOrderCode} ({o.channelCode === 'DIGIKALA' ? 'دیجی‌کالا' : 'باسلام'} — {formatToman(o.grossAmountToman)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        کد دسته تسویه
                      </label>
                      <input
                        type="text"
                        required
                        value={reconBatchCode}
                        onChange={(e) => setReconBatchCode(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        دوره شمسی
                      </label>
                      <input
                        type="text"
                        required
                        value={reconPeriodFa}
                        onChange={(e) => setReconPeriodFa(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        کمیسیون کسرشده واقعی
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={reconActualComm}
                        onChange={(e) => setReconActualComm(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        جریمه / کسورات مازاد
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={reconActualPenalty}
                        onChange={(e) => setReconActualPenalty(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 font-mono text-xs tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      مبلغ خالص واریزشده توسط مارکت‌پلیس (تومان)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={reconActualPaid}
                      onChange={(e) => setReconActualPaid(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums"
                    />
                  </div>

                  {liveReconPreview && (
                    <div
                      className={`rounded-lg border p-3 text-xs ${
                        liveReconPreview.reconciliationStatus ===
                        'DISCREPANCY_DETECTED'
                          ? 'border-red-200 bg-red-50/70 text-red-900'
                          : 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                      }`}
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span>اختلاف محاسبه‌شده:</span>
                        <span className="font-mono tabular-nums">
                          {formatToman(liveReconPreview.discrepancyToman)}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px]">
                        {liveReconPreview.discrepancyNoteFa}
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busyAction !== null}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    <Save className="h-4 w-4" />
                    <span>ثبت تسویه و به‌روزرسانی مغایرت</span>
                  </button>
                </div>
              </form>
            </div>

            {/* خروجی‌های اکسل راست‌به‌چپ فصل ۱۳ */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-emerald-700" />
                  <span className="text-sm font-bold text-slate-900">
                    خروجی‌های مستقیم Excel راست‌به‌چپ (ایمن در برابر تزریق فرمول)
                  </span>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      handleDownloadExcel('SETTLEMENT_RECONCILIATION')
                    }
                    disabled={busyAction !== null}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                  >
                    <ArrowDownToLine className="h-3.5 w-3.5" />
                    <span>اکسل مغایرت‌گیری تسویه‌حساب (.xls)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      handleDownloadExcel('CHANNEL_PRICE_STOCK_MATRIX')
                    }
                    disabled={busyAction !== null}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
                  >
                    <ArrowDownToLine className="h-3.5 w-3.5" />
                    <span>اکسل ماتریس قیمت و موجودی کانال‌ها (.xls)</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
