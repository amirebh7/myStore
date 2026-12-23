'use client';

import React, { useState, useMemo, useCallback } from 'react';
import {
  RotateCcw,
  Wallet,
  ShieldCheck,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  PackageCheck,
  Truck,
  CreditCard,
  Plus,
  Trash2,
  UserCog,
  ArrowUpRight,
  ArrowDownLeft,
  Send,
  FileCheck2,
  Lock,
} from 'lucide-react';
import { formatJalaliDateTime, formatToman } from '../lib/jalali.ts';
import type { FoundationSnapshot } from './ChapterOneWorkspace.tsx';

interface ChapterSevenRmaWalletHubProps {
  snapshot: FoundationSnapshot;
  onSnapshotUpdate: (next: FoundationSnapshot) => void;
  onActionMessage: (msg: { type: 'success' | 'error'; text: string }) => void;
}

const RMA_STATUS_META: Record<
  string,
  { labelFa: string; stepIndex: number; tone: string }
> = {
  REQUESTED: {
    labelFa: 'مرحله ۱ — ثبت درخواست مشتری (در صف بررسی RMA)',
    stepIndex: 1,
    tone: 'text-amber-700 bg-amber-50 border-amber-200',
  },
  RMA_ISSUED_AWAITING_TRACKING: {
    labelFa: 'مرحله ۲ — کد RMA صادر شد (مهلت ۷۲ ساعته ثبت رهگیری)',
    stepIndex: 2,
    tone: 'text-blue-700 bg-blue-50 border-blue-200',
  },
  SHIPPED_BY_CUSTOMER: {
    labelFa: 'مرحله ۳ — ارسال توسط مشتری (در انتظار کارشناسی انبار)',
    stepIndex: 3,
    tone: 'text-indigo-700 bg-indigo-50 border-indigo-200',
  },
  INSPECTED_APPROVED_FOR_SETTLEMENT: {
    labelFa: 'مرحله ۴ — کارشناسی انبار تایید شد (در صف تسویه مالی)',
    stepIndex: 4,
    tone: 'text-teal-700 bg-teal-50 border-teal-200',
  },
  SETTLED_COMPLETED: {
    labelFa: 'مرحله ۵ — تسویه نهایی انجام و پیامک ارسال شد',
    stepIndex: 5,
    tone: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  },
  EXPIRED_NO_TRACKING: {
    labelFa: 'منقضی‌شده — عدم ثبت کد رهگیری در مهلت ۷۲ ساعته',
    stepIndex: 2,
    tone: 'text-red-700 bg-red-50 border-red-200',
  },
  REJECTED: {
    labelFa: 'رد شده توسط کارشناس مرجوعی',
    stepIndex: 2,
    tone: 'text-red-700 bg-red-50 border-red-200',
  },
};

const REASON_LABEL_FA: Record<string, string> = {
  TECHNICAL_DEFECT: 'ایراد فنی / نقص عملکرد کالا',
  WRONG_ITEM: 'مغایرت کالا با سفارش ثبت‌شده',
  PHYSICAL_DAMAGE: 'آسیب‌دیدگی فیزیکی حین حمل',
  CUSTOMER_REMORSE: 'انصراف از خرید (پلمپ سالم)',
};

const WALLET_TX_LABEL_FA: Record<string, string> = {
  RMA_REFUND_CREDIT: 'شارژ آنی از مرجوعی (RMA)',
  PURCHASE_DEBIT: 'خرید و کسر روی سبد خرید',
  WITHDRAWAL_HOLD: 'بلوکه درخواست برداشت بانکی',
  WITHDRAWAL_SETTLED: 'برداشت بانکی تسویه‌شده (پایا)',
  WITHDRAWAL_REJECTED_REFUND: 'بازگشت وجه برداشت ردشده',
};

const FIVE_STAGES = [
  { idx: 1, title: '۱. ثبت و مستندات' },
  { idx: 2, title: '۲. کد RMA و ۷۲h' },
  { idx: 3, title: '۳. رهگیری پستی' },
  { idx: 4, title: '۴. کارشناسی انبار' },
  { idx: 5, title: '۵. تسویه و پیامک' },
];

export default function ChapterSevenRmaWalletHub({
  snapshot,
  onSnapshotUpdate,
  onActionMessage,
}: ChapterSevenRmaWalletHubProps) {
  const [activeTab, setActiveTab] = useState<
    'RMA_WORKFLOW' | 'WALLET_LEDGER' | 'API_IR_KYC'
  >('RMA_WORKFLOW');
  const [busy, setBusy] = useState<boolean>(false);

  // Active RBAC Staff Actor selector for live RBAC enforcement testing
  const [actorUid, setActorUid] = useState<string>(
    snapshot.users?.[0]?.uid || 'STAFF-SUPER-01'
  );

  // Tab 1: Stage 1 Customer RMA Request Form
  const [rmaOrderNumber, setRmaOrderNumber] = useState<string>('ORD-1404-1001');
  const [rmaCustomerName, setRmaCustomerName] = useState<string>(
    'مهندس امیرمحمد رادمنش'
  );
  const [rmaCustomerPhone, setRmaCustomerPhone] =
    useState<string>('09121112233');
  const [rmaVariantId, setRmaVariantId] = useState<number>(
    snapshot.variants[0]?.id || 1
  );
  const [rmaWarehouseId, setRmaWarehouseId] = useState<number>(
    snapshot.warehouses[0]?.id || 1
  );
  const [rmaSerialCode, setRmaSerialCode] =
    useState<string>('SN-VM20V-1404-8802');
  const [rmaQty, setRmaQty] = useState<number>(1);
  const [rmaReasonCode, setRmaReasonCode] = useState<
    'TECHNICAL_DEFECT' | 'WRONG_ITEM' | 'PHYSICAL_DAMAGE' | 'CUSTOMER_REMORSE'
  >('TECHNICAL_DEFECT');
  const [rmaCustomerNote, setRmaCustomerNote] = useState<string>(
    'دستگاه در حالت کارکرد چکشی لرزش غیرعادی دارد؛ تصویر پلاک سریال و لیبل پستی روی کارتن پیوست شده است.'
  );
  const [rmaEvidenceFiles, setRmaEvidenceFiles] = useState<
    Array<{ titleFa: string; fileName: string; mediaType: 'IMAGE' | 'VIDEO' }>
  >([
    {
      titleFa: 'تصویر واضح کالا و پلاک سریال',
      fileName: 'evidence-product-serial.jpg',
      mediaType: 'IMAGE',
    },
    {
      titleFa: 'تصویر لیبل پستی روی کارتن',
      fileName: 'evidence-postal-label.jpg',
      mediaType: 'IMAGE',
    },
  ]);
  const [newEvidenceTitle, setNewEvidenceTitle] = useState<string>('');
  const [newEvidenceType, setNewEvidenceType] = useState<'IMAGE' | 'VIDEO'>(
    'VIDEO'
  );
  const [rmaRefundMethod, setRmaRefundMethod] = useState<
    'WALLET' | 'BANK_CARD'
  >('WALLET');
  const [rmaRefundCard, setRmaRefundCard] =
    useState<string>('6037991899999999');
  const [rmaRefundSheba, setRmaRefundSheba] = useState<string>(
    'IR062960000000100324200001'
  );

  // Per-RMA inline inputs for Stage 3 (Tracking) & Stage 4 (Warehouse Inspection)
  const [trackingDraftByRma, setTrackingDraftByRma] = useState<
    Record<
      number,
      {
        carrier: 'POST' | 'TIPAX' | 'MASHHAD_COURIER';
        trackingCode: string;
        receiptRef: string;
      }
    >
  >({});
  const [inspectionNoteByRma, setInspectionNoteByRma] = useState<
    Record<number, string>
  >({});

  // Tab 2: Wallet Ledger Controls
  const [walletUserId, setWalletUserId] = useState<number>(
    snapshot.users?.[0]?.id || 1
  );
  const [spendSessionKey, setSpendSessionKey] = useState<string>(
    snapshot.cartSessions?.[0]?.sessionKey || 'GUEST-CART-1404-001'
  );
  const [spendAmountToman, setSpendAmountToman] = useState<number>(1000000);
  const [withdrawAmountToman, setWithdrawAmountToman] =
    useState<number>(500000);
  const [withdrawCardNumber, setWithdrawCardNumber] =
    useState<string>('6037991899999999');
  const [withdrawShebaNumber, setWithdrawShebaNumber] = useState<string>(
    'IR062960000000100324200001'
  );

  // Tab 3: api.ir Just-in-Time KYC Console
  const [kycPhone, setKycPhone] = useState<string>('۰۹۱۲۱۱۱۲۲۳۳');
  const [kycNationalCode, setKycNationalCode] = useState<string>('۰۰۷۹۰۲۶۹۴۵');
  const [kycCardNumber, setKycCardNumber] =
    useState<string>('۶۰۳۷۹۹۱۸۹۹۹۹۹۹۹۹');
  const [kycShebaNumber, setKycShebaNumber] = useState<string>(
    'IR۰۶۲۹۶۰۰۰۰۰۰۰۱۰۰۳۲۴۲۰۰۰۰۱'
  );
  const [lastKycBanner, setLastKycBanner] = useState<{
    isFullyVerified: boolean;
    verificationCode: string;
    executionMode: string;
    providerMessageFa: string;
  } | null>(null);

  const staffUsers = useMemo(() => snapshot.users ?? [], [snapshot.users]);
  const rmaList = useMemo(
    () => snapshot.rmaRequests ?? [],
    [snapshot.rmaRequests]
  );
  const walletTxList = useMemo(
    () => snapshot.walletTransactions ?? [],
    [snapshot.walletTransactions]
  );
  const apiIrList = useMemo(
    () => snapshot.apiIrVerifications ?? [],
    [snapshot.apiIrVerifications]
  );
  const cartSessionList = useMemo(
    () => snapshot.cartSessions ?? [],
    [snapshot.cartSessions]
  );

  const activeStaff = useMemo(
    () => staffUsers.find((u) => u.uid === actorUid) || staffUsers[0] || null,
    [staffUsers, actorUid]
  );

  const selectedWalletUser = useMemo(
    () => staffUsers.find((u) => u.id === walletUserId) || staffUsers[0] || null,
    [staffUsers, walletUserId]
  );

  const variantLookup = useMemo(() => {
    const map = new Map<
      number,
      {
        sku: string;
        priceToman: number;
        productTitleFa: string;
        isReturnable: boolean;
      }
    >();
    const prodMap = new Map(snapshot.products.map((p) => [p.id, p]));
    for (const v of snapshot.variants) {
      const p = prodMap.get(v.productId);
      map.set(v.id, {
        sku: v.sku,
        priceToman: v.priceToman,
        productTitleFa: p?.titleFa || v.sku,
        isReturnable: p?.isReturnable ?? true,
      });
    }
    return map;
  }, [snapshot.products, snapshot.variants]);

  const selectedVariantInfo = variantLookup.get(rmaVariantId);

  const walletKpis = useMemo(() => {
    const targetId = selectedWalletUser?.id;
    const txs = targetId
      ? walletTxList.filter((t) => t.userId === targetId)
      : walletTxList;
    let totalRmaCredits = 0;
    let totalPurchaseDebits = 0;
    let pendingWithdrawals = 0;
    for (const tx of txs) {
      if (tx.txType === 'RMA_REFUND_CREDIT' && tx.amountToman > 0) {
        totalRmaCredits += tx.amountToman;
      } else if (tx.txType === 'PURCHASE_DEBIT') {
        totalPurchaseDebits += Math.abs(tx.amountToman);
      } else if (tx.status === 'PENDING_FINANCE_SETTLEMENT') {
        pendingWithdrawals += Math.abs(tx.amountToman);
      }
    }
    return {
      balanceToman: selectedWalletUser?.walletBalanceToman ?? 0,
      totalRmaCredits,
      totalPurchaseDebits,
      pendingWithdrawals,
    };
  }, [selectedWalletUser, walletTxList]);

  const callChapter7Bff = useCallback(
    async (payload: Record<string, unknown>) => {
      setBusy(true);
      try {
        const res = await fetch('/api/bff/rma-wallet', {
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
          throw new Error(json.error || 'عملیات فصل ۷ با خطا مواجه شد.');
        }
        onActionMessage({
          type: 'success',
          text: json.message || 'عملیات فصل ۷ با موفقیت انجام شد.',
        });
        return json;
      } catch (err) {
        onActionMessage({
          type: 'error',
          text:
            err instanceof Error
              ? err.message
              : 'خطا در برقراری ارتباط با لایه BFF فصل ۷.',
        });
        return null;
      } finally {
        setBusy(false);
      }
    },
    [actorUid, onSnapshotUpdate, onActionMessage]
  );

  const handleAddEvidenceItem = () => {
    const cleanTitle = newEvidenceTitle.trim();
    if (!cleanTitle) return;
    const ext = newEvidenceType === 'VIDEO' ? 'mp4' : 'jpg';
    setRmaEvidenceFiles((prev) => [
      ...prev,
      {
        titleFa: cleanTitle,
        fileName: `rma-evidence-${prev.length + 1}.${ext}`,
        mediaType: newEvidenceType,
      },
    ]);
    setNewEvidenceTitle('');
  };

  const handleSubmitStage1Rma = async (e: React.FormEvent) => {
    e.preventDefault();
    await callChapter7Bff({
      action: 'CREATE_RMA_REQUEST',
      orderNumber: rmaOrderNumber,
      userId: selectedWalletUser?.id,
      customerNameFa: rmaCustomerName,
      customerPhoneRaw: rmaCustomerPhone,
      variantId: rmaVariantId,
      warehouseId: rmaWarehouseId,
      serialCode: rmaSerialCode.trim() || undefined,
      quantity: rmaQty,
      reasonCode: rmaReasonCode,
      customerNoteFa: rmaCustomerNote,
      evidenceFiles: rmaEvidenceFiles,
      refundMethod: rmaRefundMethod,
      refundCardNumberRaw:
        rmaRefundMethod === 'BANK_CARD' ? rmaRefundCard : undefined,
      refundShebaNumberRaw:
        rmaRefundMethod === 'BANK_CARD' ? rmaRefundSheba : undefined,
    });
  };

  const handleRunApiIr = async (
    simulationMode: 'AUTO_OR_MATCH' | 'SIMULATE_MATCH' | 'SIMULATE_MISMATCH'
  ) => {
    const res = await callChapter7Bff({
      action: 'VERIFY_API_IR',
      userId: selectedWalletUser?.id,
      phoneRaw: kycPhone,
      nationalCodeRaw: kycNationalCode,
      cardNumberRaw: kycCardNumber,
      shebaNumberRaw: kycShebaNumber,
      simulationMode,
    });
    if (res?.result?.verification) {
      const v = res.result.verification;
      setLastKycBanner({
        isFullyVerified: Boolean(v.isFullyVerified),
        verificationCode: String(v.verificationCode),
        executionMode: String(v.executionMode),
        providerMessageFa: String(v.providerMessageFa),
      });
    }
  };

  return (
    <section
      id="chapter-7-hub"
      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-6"
    >
      {/* Section Header & Active RBAC Staff Switcher */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-6">
        <div className="space-y-2">
          <div className="text-xs text-slate-500">
            <span>فصل ۷ نقشه راه</span>
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span>چرخه ۵ مرحله‌ای مرجوعی (RMA)</span>
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span>کیف پول داخلی</span>
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span className="font-mono">api.ir Just-in-Time KYC</span>
          </div>
          <h2 className="text-2xl font-bold text-slate-900">
            مرکز جامع مرجوعی کالا (RMA)، دفتر کل کیف پول و احراز هویت مقطعی
            api.ir
          </h2>
          <p className="text-sm text-slate-600 max-w-3xl">
            مدیریت کامل ۵ مرحله مرجوعی با کنترل کالاهای غیرقابل مرجوعی، الزام
            حداقل ۲ مستند تصویری، صدور کد یکتای RMA و ضرب‌الاجل ۷۲ ساعته ثبت کد
            رهگیری پستی، کارشناسی انبار با بازگشت اتمیک موجودی، دفتر کل کیف پول و
            استعلام سه‌گانه تطابق کارت، کد ملی و موبایل در{' '}
            <span className="font-mono">api.ir</span>.
          </p>
        </div>

        {/* Active RBAC Staff Selector */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 w-full sm:min-w-[320px] sm:max-w-md space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
              <UserCog className="w-3.5 h-3.5 text-blue-600" />
              <span>اپراتور فعال (تست زنده RBAC)</span>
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
          <div className="text-[11px] text-slate-600 leading-relaxed">
            نقش‌ها:{' '}
            <span className="font-mono text-slate-800">
              {activeStaff?.roles.join(' · ') || '—'}
            </span>
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            انبارهای مجاز:{' '}
            <span className="font-mono text-slate-800">
              {activeStaff?.allowedWarehouseIds?.length
                ? activeStaff.allowedWarehouseIds.map((id) => `#${id}`).join('، ')
                : 'بدون دسترسی انبار'}
            </span>
          </div>
        </div>
      </div>

      {/* Single-line Chapter 7 Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto pb-px">
        <button
          type="button"
          onClick={() => setActiveTab('RMA_WORKFLOW')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'RMA_WORKFLOW'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <RotateCcw className="w-4 h-4" />
          <span>چرخه ۵ مرحله‌ای مرجوعی RMA ({formatToman(rmaList.length)})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('WALLET_LEDGER')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'WALLET_LEDGER'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Wallet className="w-4 h-4" />
          <span>
            دفتر کل کیف پول داخلی ({formatToman(walletKpis.balanceToman)} تومان)
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('API_IR_KYC')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'API_IR_KYC'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>
            کنسول احراز هویت مقطعی api.ir ({formatToman(apiIrList.length)})
          </span>
        </button>
      </div>

      {/* TAB 1: 5-STAGE RMA WORKFLOW */}
      {activeTab === 'RMA_WORKFLOW' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Stage 1 Customer RMA Form */}
          <form
            onSubmit={handleSubmitStage1Rma}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
          >
            <div className="space-y-1">
              <div className="text-xs font-semibold text-blue-700">
                مرحله ۱ · ثبت درخواست مرجوعی توسط مشتری
              </div>
              <h3 className="text-base font-bold text-slate-900">
                فرم درخواست مرجوعی با کنترل قابلیت عودت و الزام ۲ مستند
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  شماره سفارش
                </label>
                <input
                  type="text"
                  value={rmaOrderNumber}
                  onChange={(e) => setRmaOrderNumber(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  شماره موبایل خریدار
                </label>
                <input
                  type="text"
                  value={rmaCustomerPhone}
                  onChange={(e) => setRmaCustomerPhone(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                  required
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">
                نام خریدار
              </label>
              <input
                type="text"
                value={rmaCustomerName}
                onChange={(e) => setRmaCustomerName(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                required
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">
                انتخاب کالا و تنوع (تست کالاهای غیرقابل مرجوعی)
              </label>
              <select
                value={rmaVariantId}
                onChange={(e) => setRmaVariantId(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-600"
              >
                {snapshot.variants.map((v) => {
                  const info = variantLookup.get(v.id);
                  return (
                    <option key={v.id} value={v.id}>
                      {info?.isReturnable === false
                        ? '[غیرقابل مرجوعی] '
                        : '[قابل مرجوعی] '}
                      {info?.productTitleFa} — {v.colorFa} (
                      {formatToman(v.priceToman)} ت)
                    </option>
                  );
                })}
              </select>
              {selectedVariantInfo && !selectedVariantInfo.isReturnable && (
                <div className="flex items-start gap-2 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 mt-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <span>
                    این کالا دارای پرچم{' '}
                    <span className="font-mono">isReturnable = false</span> است؛
                    در صورت ارسال فرم، سرور طبق سیاست مرجوعی درخواست را مسدود
                    می‌کند.
                  </span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1 sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700">
                  انبار مرجع بازگشت
                </label>
                <select
                  value={rmaWarehouseId}
                  onChange={(e) => setRmaWarehouseId(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                >
                  {snapshot.warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      #{w.id} — {w.nameFa}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  تعداد
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={rmaQty}
                  onChange={(e) => setRmaQty(Number(e.target.value) || 1)}
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  علت مرجوعی (تعیین خودکار مسئول هزینه ارسال)
                </label>
                <select
                  value={rmaReasonCode}
                  onChange={(e) =>
                    setRmaReasonCode(
                      e.target.value as
                        | 'TECHNICAL_DEFECT'
                        | 'WRONG_ITEM'
                        | 'PHYSICAL_DAMAGE'
                        | 'CUSTOMER_REMORSE'
                    )
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                >
                  <option value="TECHNICAL_DEFECT">
                    ایراد فنی / نقص عملکرد (هزینه ارسال: فروشگاه)
                  </option>
                  <option value="WRONG_ITEM">
                    مغایرت کالا با سفارش (هزینه ارسال: فروشگاه)
                  </option>
                  <option value="PHYSICAL_DAMAGE">
                    آسیب فیزیکی حین حمل (هزینه ارسال: فروشگاه)
                  </option>
                  <option value="CUSTOMER_REMORSE">
                    انصراف از خرید (هزینه ارسال: مشتری)
                  </option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  شماره سریال کالا (اختیاری)
                </label>
                <input
                  type="text"
                  value={rmaSerialCode}
                  onChange={(e) => setRmaSerialCode(e.target.value)}
                  placeholder="SN-VM20V-1404-8802"
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
              سیاست هزینه ارسال مرجوعی:{' '}
              <strong className="text-slate-900">
                {rmaReasonCode === 'CUSTOMER_REMORSE'
                  ? 'بر عهده خریدار (انصراف از خرید با حفظ پلمپ)'
                  : 'بر عهده فروشگاه (استثنای قانونی اینماد بابت ایراد فنی/مغایرت)'}
              </strong>
            </div>

            {/* Interactive Evidence Upload List (>= 2 required) */}
            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800">
                  مستندات تصویری/ویدیویی پیوست (حداقل ۲ مورد الزامی)
                </span>
                <span
                  className={`font-mono tabular-nums font-semibold ${
                    rmaEvidenceFiles.length >= 2
                      ? 'text-emerald-700'
                      : 'text-red-600'
                  }`}
                >
                  {formatToman(rmaEvidenceFiles.length)} / ۲ فایل
                </span>
              </div>

              <div className="space-y-1.5">
                {rmaEvidenceFiles.map((ev, idx) => (
                  <div
                    key={`${ev.fileName}-${idx}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 truncate">
                        {ev.titleFa}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {ev.mediaType} · {ev.fileName}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setRmaEvidenceFiles((prev) =>
                          prev.filter((_, i) => i !== idx)
                        )
                      }
                      className="p-1 text-slate-400 hover:text-red-600 transition-colors"
                      title="حذف مستند (برای تست خطای کمتر از ۲ مدرک)"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newEvidenceTitle}
                  onChange={(e) => setNewEvidenceTitle(e.target.value)}
                  placeholder="عنوان مستند جدید (مثلاً ویدیوی تست کلید دستگاه)"
                  className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                />
                <select
                  value={newEvidenceType}
                  onChange={(e) =>
                    setNewEvidenceType(e.target.value as 'IMAGE' | 'VIDEO')
                  }
                  className="px-2 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="IMAGE">عکس</option>
                  <option value="VIDEO">ویدیو</option>
                </select>
                <button
                  type="button"
                  onClick={handleAddEvidenceItem}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-slate-100 text-slate-800 rounded-lg hover:bg-slate-200 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>افزودن</span>
                </button>
              </div>
            </div>

            {/* Refund Method */}
            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <label className="block text-xs font-semibold text-slate-800">
                روش عودت وجه پس از کارشناسی انبار
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setRmaRefundMethod('WALLET')}
                  className={`p-3 rounded-lg border text-right text-xs transition-colors ${
                    rmaRefundMethod === 'WALLET'
                      ? 'border-blue-600 bg-blue-50/50 text-blue-900 font-semibold'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div>شارژ آنی کیف پول داخلی</div>
                  <div className="text-[11px] font-normal text-slate-500 mt-0.5">
                    قابل خرید فوری یا برداشت بعدی
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setRmaRefundMethod('BANK_CARD')}
                  className={`p-3 rounded-lg border text-right text-xs transition-colors ${
                    rmaRefundMethod === 'BANK_CARD'
                      ? 'border-blue-600 bg-blue-50/50 text-blue-900 font-semibold'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div>عودت به همان کارت/شبا</div>
                  <div className="text-[11px] font-normal text-slate-500 mt-0.5">
                    نیازمند تطابق سه‌گانه api.ir
                  </div>
                </button>
              </div>

              {rmaRefundMethod === 'BANK_CARD' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1">
                    <label className="block text-[11px] text-slate-600">
                      شماره کارت ۱۶ رقمی خریدار
                    </label>
                    <input
                      type="text"
                      value={rmaRefundCard}
                      onChange={(e) => setRmaRefundCard(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] text-slate-600">
                      شماره شبا ۲۴ رقمی (IR...)
                    </label>
                    <input
                      type="text"
                      value={rmaRefundSheba}
                      onChange={(e) => setRmaRefundSheba(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">
                توضیحات مشتری
              </label>
              <textarea
                rows={2}
                value={rmaCustomerNote}
                onChange={(e) => setRmaCustomerNote(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>
                {busy
                  ? 'در حال ثبت در PostgreSQL...'
                  : 'ثبت درخواست مرجوعی (مرحله ۱)'}
              </span>
            </button>
          </form>

          {/* Right Column: Live 5-Stage RMA Pipeline Cards */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                صف زنده پرونده‌های مرجوعی (۵ مرحله با کنترل RBAC و تایمر ۷۲
                ساعته)
              </h3>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {formatToman(rmaList.length)} پرونده
              </span>
            </div>

            {rmaList.length === 0 ? (
              <div className="p-8 text-center border border-slate-200 rounded-xl text-sm text-slate-500 bg-slate-50">
                هنوز پرونده مرجوعی ثبت نشده است.
              </div>
            ) : (
              rmaList.map((rma) => {
                const statusInfo = RMA_STATUS_META[rma.status] || {
                  labelFa: rma.status,
                  stepIndex: 1,
                  tone: 'text-slate-700 bg-slate-50 border-slate-200',
                };
                const vInfo = variantLookup.get(rma.variantId);
                const trackingDraft = trackingDraftByRma[rma.id] || {
                  carrier: 'TIPAX' as const,
                  trackingCode: `TPX-1404-${String(550000 + rma.id)}`,
                  receiptRef: `receipt-rma-${rma.id}.jpg`,
                };
                const inspectionDraft =
                  inspectionNoteByRma[rma.id] ??
                  'بسته با کد RMA منطبق بود؛ کالا در حضور کارشناس تست و تایید شد.';

                return (
                  <article
                    key={rma.id}
                    className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
                  >
                    {/* Header Row */}
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono font-bold text-slate-900">
                            {rma.rmaCode || `درخواست #${rma.id} (بدون کد RMA)`}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">
                            سفارش: {rma.orderNumber}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{rma.customerNameFa}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{rma.customerPhone}</span>
                        </div>
                        <div className="text-sm font-bold text-slate-900">
                          {vInfo?.productTitleFa || `تنوع #${rma.variantId}`}
                        </div>
                      </div>

                      <div className="text-left">
                        <div className="text-sm font-bold font-mono tabular-nums text-slate-900">
                          {formatToman(rma.refundAmountToman)} تومان
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {rma.refundMethod === 'WALLET'
                            ? 'عودت به کیف پول داخلی'
                            : 'عودت به کارت/شبا (الزام api.ir)'}
                        </div>
                      </div>
                    </div>

                    {/* Status Line & 5-Stage Progress Strip */}
                    <div
                      className={`px-3 py-2 rounded-lg border text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${statusInfo.tone}`}
                    >
                      <span>{statusInfo.labelFa}</span>
                      <span className="font-mono text-[11px] font-normal">
                        {REASON_LABEL_FA[rma.reasonCode] || rma.reasonCode} ·
                        هزینه ارسال:{' '}
                        {rma.shippingCostPayer === 'CUSTOMER'
                          ? 'مشتری'
                          : 'فروشگاه (اینماد)'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                      {FIVE_STAGES.map((st) => {
                        const isExpiredOrRejected =
                          rma.status === 'EXPIRED_NO_TRACKING' ||
                          rma.status === 'REJECTED';
                        const reached = st.idx <= statusInfo.stepIndex;
                        const activeTone =
                          isExpiredOrRejected && st.idx === statusInfo.stepIndex
                            ? 'bg-red-600 text-white'
                            : reached
                              ? 'bg-slate-900 text-white'
                              : 'bg-slate-100 text-slate-500';
                        return (
                          <div
                            key={st.idx}
                            className={`px-2 py-1.5 rounded text-[11px] font-medium text-center truncate ${activeTone}`}
                          >
                            {st.title}
                          </div>
                        );
                      })}
                    </div>

                    {/* Details & Metadata */}
                    <div className="text-xs text-slate-600 space-y-1.5 bg-slate-50 border border-slate-100 rounded-lg p-3">
                      <p className="leading-relaxed">{rma.customerNoteFa}</p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 pt-1">
                        <span>
                          مستندات پیوست:{' '}
                          <strong className="text-slate-800">
                            {formatToman(rma.evidenceFilesJson?.length || 0)}{' '}
                            فایل
                          </strong>
                        </span>
                        {rma.serialCode && (
                          <span>
                            سریال:{' '}
                            <span className="font-mono text-slate-800">
                              {rma.serialCode}
                            </span>
                          </span>
                        )}
                        <span>
                          انبار مرجع:{' '}
                          <span className="font-mono text-slate-800">
                            #{rma.warehouseId}
                          </span>
                        </span>
                        <span>
                          ثبت:{' '}
                          <span className="font-mono">
                            {formatJalaliDateTime(rma.createdAt)}
                          </span>
                        </span>
                      </div>

                      {rma.returnWarehouseAddressFa && (
                        <div className="pt-1.5 border-t border-slate-200/70 text-[11px] text-slate-700">
                          <strong>آدرس برگشت و دستورالعمل:</strong>{' '}
                          {rma.returnWarehouseAddressFa}
                        </div>
                      )}

                      {rma.trackingDeadlineAt &&
                        rma.status === 'RMA_ISSUED_AWAITING_TRACKING' && (
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-blue-700 pt-1">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              ضرب‌الاجل ۷۲ ساعته ثبت کد رهگیری پستی:{' '}
                              <span className="font-mono">
                                {formatJalaliDateTime(rma.trackingDeadlineAt)}
                              </span>
                            </span>
                          </div>
                        )}

                      {rma.returnTrackingCode && (
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-indigo-800 pt-1">
                          <Truck className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            ارسال بازگشتی ({rma.returnCarrier}):{' '}
                            <strong className="font-mono">
                              {rma.returnTrackingCode}
                            </strong>
                          </span>
                          {rma.returnReceiptRef && (
                            <span className="font-mono text-slate-500">
                              · رسید: {rma.returnReceiptRef}
                            </span>
                          )}
                        </div>
                      )}

                      {rma.inspectionNoteFa && (
                        <div className="pt-1.5 border-t border-slate-200/70 text-[11px] text-emerald-800">
                          <strong>گزارش کارشناسی انبار ({rma.inspectionOutcome}):</strong>{' '}
                          {rma.inspectionNoteFa}
                        </div>
                      )}
                    </div>

                    {/* STAGE-SPECIFIC INTERACTIVE CONTROLS */}
                    {rma.status === 'REQUESTED' && (
                      <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            callChapter7Bff({
                              action: 'ISSUE_RMA_CODE',
                              rmaRequestId: rma.id,
                              decision: 'APPROVE_ISSUE_RMA',
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
                        >
                          <FileCheck2 className="w-3.5 h-3.5" />
                          <span>
                            مرحله ۲: تایید و صدور کد RMA (شروع تایمر ۷۲h)
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            callChapter7Bff({
                              action: 'ISSUE_RMA_CODE',
                              rmaRequestId: rma.id,
                              decision: 'REJECT',
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>رد درخواست مرجوعی</span>
                        </button>
                        <span className="text-[11px] text-slate-500">
                          نیازمند نقش: کارشناس مرجوعی (MODERATE_REVIEWS_RMA)
                        </span>
                      </div>
                    )}

                    {rma.status === 'RMA_ISSUED_AWAITING_TRACKING' && (
                      <div className="space-y-3 pt-2 border-t border-slate-100">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <select
                            value={trackingDraft.carrier}
                            onChange={(e) =>
                              setTrackingDraftByRma((prev) => ({
                                ...prev,
                                [rma.id]: {
                                  ...trackingDraft,
                                  carrier: e.target.value as
                                    | 'POST'
                                    | 'TIPAX'
                                    | 'MASHHAD_COURIER',
                                },
                              }))
                            }
                            className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                          >
                            <option value="POST">پست پیشتاز</option>
                            <option value="TIPAX">تیپاکس</option>
                            <option value="MASHHAD_COURIER">پیک شهری مشهد</option>
                          </select>
                          <input
                            type="text"
                            value={trackingDraft.trackingCode}
                            onChange={(e) =>
                              setTrackingDraftByRma((prev) => ({
                                ...prev,
                                [rma.id]: {
                                  ...trackingDraft,
                                  trackingCode: e.target.value,
                                },
                              }))
                            }
                            placeholder="کد رهگیری پستی/تیپاکس"
                            className="px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                          />
                          <input
                            type="text"
                            value={trackingDraft.receiptRef}
                            onChange={(e) =>
                              setTrackingDraftByRma((prev) => ({
                                ...prev,
                                [rma.id]: {
                                  ...trackingDraft,
                                  receiptRef: e.target.value,
                                },
                              }))
                            }
                            placeholder="فایل رسید پستی"
                            className="px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              callChapter7Bff({
                                action: 'SUBMIT_RMA_TRACKING',
                                rmaRequestId: rma.id,
                                returnCarrier: trackingDraft.carrier,
                                returnTrackingCodeRaw:
                                  trackingDraft.trackingCode,
                                returnReceiptRef: trackingDraft.receiptRef,
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            <span>مرحله ۳: ثبت کد رهگیری و رسید ارسال</span>
                          </button>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              callChapter7Bff({
                                action: 'SIMULATE_RMA_72H_EXPIRY',
                                rmaRequestId: rma.id,
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-300 rounded-lg hover:bg-amber-100 disabled:opacity-50"
                          >
                            <Clock className="w-3.5 h-3.5" />
                            <span>شبیه‌ساز انقضای ۷۲ ساعته (بدون رهگیری)</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {rma.status === 'SHIPPED_BY_CUSTOMER' && (
                      <div className="space-y-2.5 pt-2 border-t border-slate-100">
                        <input
                          type="text"
                          value={inspectionDraft}
                          onChange={(e) =>
                            setInspectionNoteByRma((prev) => ({
                              ...prev,
                              [rma.id]: e.target.value,
                            }))
                          }
                          placeholder="یادداشت کارشناس فنی انبار پس از بررسی بسته..."
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                        />
                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              callChapter7Bff({
                                action: 'INSPECT_RMA_WAREHOUSE',
                                rmaRequestId: rma.id,
                                inspectionOutcome: 'RESTOCK_SELLABLE',
                                inspectionNoteFa: inspectionDraft,
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <PackageCheck className="w-3.5 h-3.5" />
                            <span>
                              مرحله ۴: تایید سلامت و بازگشت اتمیک به موجودی فروش
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              callChapter7Bff({
                                action: 'INSPECT_RMA_WAREHOUSE',
                                rmaRequestId: rma.id,
                                inspectionOutcome: 'DAMAGED_QUARANTINE',
                                inspectionNoteFa: inspectionDraft,
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-300 rounded-lg hover:bg-amber-100 disabled:opacity-50"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>ثبت معیوب و انتقال به قرنطینه/تعمیر</span>
                          </button>
                          <span className="text-[11px] text-slate-500">
                            نیازمند نقش: مدیر انبار #{rma.warehouseId}{' '}
                            (WAREHOUSE_STOCK_OP)
                          </span>
                        </div>
                      </div>
                    )}

                    {rma.status === 'INSPECTED_APPROVED_FOR_SETTLEMENT' && (
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            callChapter7Bff({
                              action: 'SETTLE_RMA_REFUND',
                              rmaRequestId: rma.id,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-blue-600 disabled:opacity-50 transition-colors"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>
                            مرحله ۵: تسویه نهایی مالی (
                            {rma.refundMethod === 'WALLET'
                              ? 'شارژ آنی کیف پول'
                              : 'واریز بانکی با تطابق api.ir'}
                            ) + ارسال پیامک اتمام
                          </span>
                        </button>
                        <span className="text-[11px] text-slate-500">
                          نیازمند نقش: کارشناس مالی (SETTLE_RMA_WALLET)
                        </span>
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 2: INTERNAL WALLET LEDGER */}
      {activeTab === 'WALLET_LEDGER' && (
        <div className="space-y-6">
          {/* Account selector + KPI Strip */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
            <div className="lg:col-span-1 bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                حساب کیف پول مشتری
              </label>
              <select
                value={walletUserId}
                onChange={(e) => setWalletUserId(Number(e.target.value))}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              >
                {staffUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullNameFa || u.email} (
                    {formatToman(u.walletBalanceToman)} ت)
                  </option>
                ))}
              </select>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
              <div className="text-xs text-slate-500">موجودی قابل استفاده</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900">
                {formatToman(walletKpis.balanceToman)}{' '}
                <span className="text-xs font-sans font-normal text-slate-500">
                  تومان
                </span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
              <div className="text-xs text-slate-500">مجموع شارژ مرجوعی RMA</div>
              <div className="text-xl font-bold font-mono tabular-nums text-emerald-700">
                +{formatToman(walletKpis.totalRmaCredits)}{' '}
                <span className="text-xs font-sans font-normal text-slate-500">
                  تومان
                </span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
              <div className="text-xs text-slate-500">خرید مستقیم از کیف پول</div>
              <div className="text-xl font-bold font-mono tabular-nums text-blue-700">
                {formatToman(walletKpis.totalPurchaseDebits)}{' '}
                <span className="text-xs font-sans font-normal text-slate-500">
                  تومان
                </span>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
              <div className="text-xs text-slate-500">در انتظار تسویه پایا</div>
              <div className="text-xl font-bold font-mono tabular-nums text-amber-700">
                {formatToman(walletKpis.pendingWithdrawals)}{' '}
                <span className="text-xs font-sans font-normal text-slate-500">
                  تومان
                </span>
              </div>
            </div>
          </div>

          {/* Two Side-by-Side Action Cards: Spend on Cart & Withdraw to Same Card */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Spend on Active Cart */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700">
                  <ArrowDownLeft className="w-4 h-4" />
                  <span>خرید از محل موجودی کیف پول</span>
                </div>
                <h3 className="text-sm font-bold text-slate-900">
                  کسر اتمیک موجودی کیف پول از مبلغ قابل پرداخت سبد خرید
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs text-slate-700">
                    انتخاب سبد خرید فعال
                  </label>
                  <select
                    value={spendSessionKey}
                    onChange={(e) => setSpendSessionKey(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg bg-white"
                  >
                    {cartSessionList.map((c) => (
                      <option key={c.sessionKey} value={c.sessionKey}>
                        {c.sessionKey} (مانده: {formatToman(c.payableToman)} ت)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs text-slate-700">
                    مبلغ کسر از کیف پول (تومان)
                  </label>
                  <input
                    type="number"
                    min={10000}
                    step={50000}
                    value={spendAmountToman}
                    onChange={(e) =>
                      setSpendAmountToman(Number(e.target.value) || 0)
                    }
                    className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  callChapter7Bff({
                    action: 'SPEND_WALLET_ON_CART',
                    userId: selectedWalletUser?.id,
                    sessionKey: spendSessionKey,
                    amountToman: spendAmountToman,
                  })
                }
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                <Wallet className="w-4 h-4" />
                <span>اعمال و کسر از کیف پول روی سبد انتخاب‌شده</span>
              </button>
            </div>

            {/* Withdraw to Same Card/Sheba (Gated by api.ir Match) */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                  <ArrowUpRight className="w-4 h-4" />
                  <span>برداشت به همان کارت/شبا (الزام تطابق api.ir)</span>
                </div>
                <h3 className="text-sm font-bold text-slate-900">
                  ثبت درخواست برداشت وجه بانکی و ارسال به صف کارشناس مالی
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs text-slate-700">
                    مبلغ برداشت (تومان)
                  </label>
                  <input
                    type="number"
                    min={50000}
                    step={50000}
                    value={withdrawAmountToman}
                    onChange={(e) =>
                      setWithdrawAmountToman(Number(e.target.value) || 0)
                    }
                    className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs text-slate-700">
                    شماره کارت ۱۶ رقمی
                  </label>
                  <input
                    type="text"
                    value={withdrawCardNumber}
                    onChange={(e) => setWithdrawCardNumber(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs text-slate-700">
                    شماره شبا ۲۴ رقمی
                  </label>
                  <input
                    type="text"
                    value={withdrawShebaNumber}
                    onChange={(e) => setWithdrawShebaNumber(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  callChapter7Bff({
                    action: 'REQUEST_WALLET_WITHDRAWAL',
                    userId: selectedWalletUser?.id,
                    amountToman: withdrawAmountToman,
                    cardNumberRaw: withdrawCardNumber,
                    shebaNumberRaw: withdrawShebaNumber,
                  })
                }
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-emerald-700 disabled:opacity-50 transition-colors"
              >
                <CreditCard className="w-4 h-4" />
                <span>ثبت درخواست برداشت به کارت تاییدشده api.ir</span>
              </button>
            </div>
          </div>

          {/* Immutable Wallet Ledger Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                دفتر کل تراکنش‌های کیف پول (Append-Only Ledger)
              </h3>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {formatToman(walletTxList.length)} ردیف ثبت‌شده
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50/70 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">شماره سند</th>
                    <th className="py-2.5 px-4 font-semibold">نوع تراکنش</th>
                    <th className="py-2.5 px-4 font-semibold">مبلغ (تومان)</th>
                    <th className="py-2.5 px-4 font-semibold">مانده پس از سند</th>
                    <th className="py-2.5 px-4 font-semibold">مرجع / کارت</th>
                    <th className="py-2.5 px-4 font-semibold">وضعیت و اقدام مالی</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {walletTxList.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4 font-mono text-slate-900 whitespace-nowrap">
                        <div>{tx.transactionNumber}</div>
                        <div className="text-[11px] text-slate-400">
                          {formatJalaliDateTime(tx.createdAt)}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">
                          {WALLET_TX_LABEL_FA[tx.txType] || tx.txType}
                        </div>
                        <div className="text-[11px] text-slate-500 max-w-sm">
                          {tx.descriptionFa}
                        </div>
                      </td>
                      <td
                        className={`py-3 px-4 font-mono font-bold tabular-nums whitespace-nowrap ${
                          tx.amountToman >= 0
                            ? 'text-emerald-700'
                            : 'text-red-700'
                        }`}
                      >
                        {tx.amountToman >= 0 ? '+' : '-'}
                        {formatToman(Math.abs(tx.amountToman))}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {formatToman(tx.balanceAfterToman)}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        <div>{tx.referenceCode || '—'}</div>
                        {tx.destinationCardNumber && (
                          <div className="text-slate-400">
                            {tx.destinationCardNumber}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {tx.status === 'PENDING_FINANCE_SETTLEMENT' ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                callChapter7Bff({
                                  action: 'SETTLE_WALLET_WITHDRAWAL',
                                  walletTransactionId: tx.id,
                                })
                              }
                              className="px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-600 rounded hover:bg-emerald-700 disabled:opacity-50"
                            >
                              تایید واریز پایا
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                callChapter7Bff({
                                  action: 'REJECT_WALLET_WITHDRAWAL',
                                  walletTransactionId: tx.id,
                                })
                              }
                              className="px-2.5 py-1 text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded hover:bg-red-100 disabled:opacity-50"
                            >
                              رد و بازگشت
                            </button>
                          </div>
                        ) : (
                          <span
                            className={`text-xs font-semibold ${
                              tx.status === 'COMPLETED'
                                ? 'text-emerald-700'
                                : 'text-red-700'
                            }`}
                          >
                            {tx.status === 'COMPLETED'
                              ? 'نهایی‌شده'
                              : 'رد شده (بازگشت وجه)'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: API.IR JUST-IN-TIME TRIPLE VERIFICATION CONSOLE */}
      {activeTab === 'API_IR_KYC' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Verification Form */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-blue-700">
                  استعلام مقطعی (Just-in-Time) پیش از تسویه بانکی
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-600">
                  <Lock className="w-3 h-3 text-slate-500" />
                  <span>
                    {snapshot.apiIrLiveTokenConfigured
                      ? 'LIVE API_IR_TOKEN فعال'
                      : 'شبیه‌ساز آماده توکن واقعی'}
                  </span>
                </span>
              </div>
              <h3 className="text-base font-bold text-slate-900">
                تطابق سه‌گانه موبایل (شاهکار)، کد ملی و شماره کارت/شبا در api.ir
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                کلاینت سرور ابتدا فرمت موبایل، کد ملی (الگوریتم ۱۰ رقمی)، کارت
                بانکی (Luhn) و شبا (IBAN Mod-97) را اعتبارسنجی می‌کند تا از هدر
                رفتن اعتبار استعلام جلوگیری شود و سپس فقط هنگام تسویه وجه به
                سرویس <span className="font-mono">s.api.ir</span> متصل می‌شود.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  شماره موبایل مالک
                </label>
                <input
                  type="text"
                  value={kycPhone}
                  onChange={(e) => setKycPhone(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  کد ملی ۱۰ رقمی
                </label>
                <input
                  type="text"
                  value={kycNationalCode}
                  onChange={(e) => setKycNationalCode(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">
                شماره کارت ۱۶ رقمی بانکی (الگوریتم Luhn)
              </label>
              <input
                type="text"
                value={kycCardNumber}
                onChange={(e) => setKycCardNumber(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">
                شماره شبا ۲۴ رقمی (IBAN Mod-97)
              </label>
              <input
                type="text"
                value={kycShebaNumber}
                onChange={(e) => setKycShebaNumber(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleRunApiIr('AUTO_OR_MATCH')}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>استعلام خودکار / اتصال زنده به api.ir</span>
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleRunApiIr('SIMULATE_MATCH')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>شبیه‌ساز تطابق موفق</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleRunApiIr('SIMULATE_MISMATCH')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-800 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 disabled:opacity-50"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>شبیه‌ساز مغایرت کارت</span>
                </button>
              </div>
            </div>

            {lastKycBanner && (
              <div
                className={`p-3.5 rounded-lg border text-xs space-y-1 ${
                  lastKycBanner.isFullyVerified
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-red-50 border-red-200 text-red-900'
                }`}
              >
                <div className="font-mono font-bold">
                  {lastKycBanner.verificationCode} ·{' '}
                  {lastKycBanner.executionMode}
                </div>
                <div>{lastKycBanner.providerMessageFa}</div>
              </div>
            )}
          </div>

          {/* Verification Audit History Table */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                سابقه استعلام‌های مقطعی api.ir ثبت‌شده در دیتابیس
              </h3>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {formatToman(apiIrList.length)} استعلام
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50/70 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">کد استعلام</th>
                    <th className="py-2.5 px-4 font-semibold">اطلاعات هویتی</th>
                    <th className="py-2.5 px-4 font-semibold">شاهکار / کارت</th>
                    <th className="py-2.5 px-4 font-semibold">نتیجه</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {apiIrList.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4 font-mono whitespace-nowrap">
                        <div className="font-semibold text-slate-900">
                          {row.verificationCode}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {row.executionMode}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {formatJalaliDateTime(row.verifiedAt)}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-700 space-y-0.5">
                        <div>موبایل: {row.phone}</div>
                        <div>کد ملی: {row.nationalCode}</div>
                        <div>کارت: {row.cardNumber}</div>
                      </td>
                      <td className="py-3 px-4 text-[11px] space-y-1 whitespace-nowrap">
                        <div
                          className={
                            row.mobileNationalMatched
                              ? 'text-emerald-700 font-semibold'
                              : 'text-red-700 font-semibold'
                          }
                        >
                          شاهکار:{' '}
                          {row.mobileNationalMatched ? 'منطبق' : 'مغایرت'}
                        </div>
                        <div
                          className={
                            row.cardNationalMatched
                              ? 'text-emerald-700 font-semibold'
                              : 'text-red-700 font-semibold'
                          }
                        >
                          کارت و کد ملی:{' '}
                          {row.cardNationalMatched ? 'منطبق' : 'مغایرت'}
                        </div>
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <div
                          className={`font-semibold ${
                            row.isFullyVerified
                              ? 'text-emerald-700'
                              : 'text-red-700'
                          }`}
                        >
                          {row.isFullyVerified
                            ? 'تاییدشده برای تسویه'
                            : 'مسدودشده (مغایرت)'}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                          {row.providerMessageFa}
                        </div>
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
