'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  Activity,
  ShieldCheck,
  DatabaseBackup,
  Download,
  Lock,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Copy,
  Check,
  ExternalLink,
  Save,
  UserCog,
  FileText,
  MessageSquare,
  Play,
} from 'lucide-react';
import { formatJalaliDateTime, formatToman } from '../lib/jalali.ts';
import {
  DEFAULT_LAUNCH_SITE_SETTINGS,
  DEFAULT_LEGAL_PAGES,
  formatBytesFa,
  LEGAL_PAGE_SLUGS,
  type BackupSnapshotRecord,
  type ChapterTenLaunchSnapshot,
  type LaunchSiteSettingsRecord,
  type LegalPageRecord,
  type LegalPageSlug,
} from '../lib/launch/trust-and-backup.ts';

export interface ChapterTenVariantOption {
  id: number;
  sku: string;
  productTitleFa: string;
  warehouseId: number;
  warehouseNameFa: string;
  sellable: number;
}

interface ChapterTenLaunchOpsHubProps {
  variantOptions?: ChapterTenVariantOption[];
  initialLaunchOps?: ChapterTenLaunchSnapshot | null;
  onLaunchOpsChange?: (next: ChapterTenLaunchSnapshot) => void;
  onActionMessage?: (msg: { type: 'success' | 'error'; text: string }) => void;
}

const RBAC_OPERATORS = [
  {
    uid: 'STAFF-SUPER-01',
    labelFa: 'مدیرکل سیستم (Super Admin — مجوز کامل بکاپ و لانچ)',
  },
  {
    uid: 'STAFF-FIN-01',
    labelFa: 'کارشناس مالی (Finance — بدون مجوز دانلود بکاپ)',
  },
  {
    uid: 'STAFF-WH-TOOLS-01',
    labelFa: 'مدیر انبار ابزارآلات (Warehouse — بدون مجوز بکاپ)',
  },
  {
    uid: 'STAFF-SEO-01',
    labelFa: 'کارشناس سئو (SEO — مجاز به ویرایش صفحات قانونی)',
  },
  {
    uid: 'STAFF-SUPPORT-01',
    labelFa: 'کارشناس پشتیبانی و مرجوعی (Support — مدیریت تیکت‌ها)',
  },
];

const INQUIRY_STATUS_FA: Record<string, { label: string; tone: string }> = {
  OPEN: { label: 'باز (جدید)', tone: 'text-red-700' },
  IN_PROGRESS: { label: 'در حال پیگیری', tone: 'text-amber-700' },
  RESOLVED: { label: 'پاسخ داده‌شده', tone: 'text-emerald-700' },
};

export default function ChapterTenLaunchOpsHub({
  variantOptions = [],
  initialLaunchOps = null,
  onLaunchOpsChange,
  onActionMessage,
}: ChapterTenLaunchOpsHubProps) {
  const [subTab, setSubTab] = useState<'CONCURRENCY' | 'BACKUPS' | 'TRUST_LEGAL'>(
    'CONCURRENCY'
  );
  const [actorUid, setActorUid] = useState<string>('STAFF-SUPER-01');
  const [launchOps, setLaunchOps] = useState<ChapterTenLaunchSnapshot>(
    initialLaunchOps ?? {
      settings: DEFAULT_LAUNCH_SITE_SETTINGS,
      legalPages: LEGAL_PAGE_SLUGS.map((slug) => DEFAULT_LEGAL_PAGES[slug]),
      backups: [],
      concurrencyRuns: [],
      supportInquiries: [],
    }
  );
  const [loading, setLoading] = useState<boolean>(!initialLaunchOps);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [localBanner, setLocalBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // فرم تست هم‌زمانی
  const effectiveVariantOptions = useMemo<ChapterTenVariantOption[]>(() => {
    if (variantOptions.length > 0) {
      const seen = new Map<string, ChapterTenVariantOption>();
      for (const opt of variantOptions) {
        const key = `${opt.id}:${opt.warehouseId}`;
        if (!seen.has(key)) {
          seen.set(key, { ...opt });
        }
      }
      return Array.from(seen.values());
    }
    return [
      {
        id: 1,
        sku: 'VM-DRL20V-YEL-4AH-24M',
        productTitleFa: 'دریل چکشی شارژی ۲۰ ولت صنعتی VoltMaster Pro',
        warehouseId: 1,
        warehouseNameFa: 'انبار مرکزی شماره ۱ — ابزارآلات صنعتی (تهران)',
        sellable: 6,
      },
    ];
  }, [variantOptions]);

  const [selectedTargetKey, setSelectedTargetKey] = useState<string>(
    `${effectiveVariantOptions[0].id}:${effectiveVariantOptions[0].warehouseId}`
  );
  const [concurrentBuyers, setConcurrentBuyers] = useState<number>(15);

  // فرم یادداشت بکاپ و کپی SHA-256
  const [backupNoteFa, setBackupNoteFa] = useState<string>(
    'نسخه پشتیبان امن پیش از انتشار نسخه لانچ (فصل ۱۰)'
  );
  const [copiedChecksumId, setCopiedChecksumId] = useState<number | null>(null);

  // فرم تنظیمات نمادهای اعتماد و پشتیبانی
  const [settingsDraft, setSettingsDraft] = useState<LaunchSiteSettingsRecord>(
    launchOps.settings
  );

  // فرم ویرایش ۵ صفحه قانونی SSR
  const [selectedLegalSlug, setSelectedLegalSlug] = useState<LegalPageSlug>('about');
  const [legalDraft, setLegalDraft] = useState<LegalPageRecord>(
    launchOps.legalPages.find((p) => p.slug === 'about') ?? DEFAULT_LEGAL_PAGES.about
  );

  const notify = useCallback(
    (type: 'success' | 'error', text: string) => {
      setLocalBanner({ type, text });
      onActionMessage?.({ type, text });
    },
    [onActionMessage]
  );

  const applySnapshot = useCallback(
    (next: ChapterTenLaunchSnapshot) => {
      setLaunchOps(next);
      setSettingsDraft(next.settings);
      const matchedLegal = next.legalPages.find(
        (p) => p.slug === selectedLegalSlug
      );
      if (matchedLegal) {
        setLegalDraft(matchedLegal);
      }
      onLaunchOpsChange?.(next);
    },
    [onLaunchOpsChange, selectedLegalSlug]
  );

  const fetchLaunchOps = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/bff/launch-ops', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data.ok && data.launchOps) {
        applySnapshot(data.launchOps as ChapterTenLaunchSnapshot);
      }
    } catch {
      notify('error', 'خطا در دریافت داده‌های عملیات لانچ فصل ۱۰.');
    } finally {
      setLoading(false);
    }
  }, [applySnapshot, notify]);

  useEffect(() => {
    if (initialLaunchOps) return;
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/bff/launch-ops', { cache: 'no-store' });
        const data = await res.json();
        if (active && res.ok && data.ok && data.launchOps) {
          applySnapshot(data.launchOps as ChapterTenLaunchSnapshot);
        }
      } catch {
        if (active) {
          notify('error', 'خطا در دریافت داده‌های عملیات لانچ فصل ۱۰.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [initialLaunchOps, applySnapshot, notify]);

  function handleSelectLegalSlug(slug: LegalPageSlug) {
    setSelectedLegalSlug(slug);
    const found =
      launchOps.legalPages.find((p) => p.slug === slug) ??
      DEFAULT_LEGAL_PAGES[slug];
    setLegalDraft(found);
  }

  async function postLaunchAction(
    actionKey: string,
    payload: Record<string, unknown>
  ) {
    setBusyAction(actionKey);
    setLocalBanner(null);
    try {
      const res = await fetch('/api/bff/launch-ops', {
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
      const data = await res.json();
      if (!res.ok || !data.ok) {
        notify('error', data.error || 'عملیات در لایه BFF ناموفق بود.');
        return null;
      }
      if (data.launchOps) {
        applySnapshot(data.launchOps as ChapterTenLaunchSnapshot);
      }
      if (data.message) {
        notify('success', data.message);
      }
      return data;
    } catch {
      notify('error', 'خطای ارتباط با سرور در عملیات فصل ۱۰.');
      return null;
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRunConcurrencyTest() {
    const [varIdStr, whIdStr] = selectedTargetKey.split(':');
    await postLaunchAction('RUN_CONCURRENCY_TEST', {
      action: 'RUN_CONCURRENCY_TEST',
      variantId: Number(varIdStr || 1),
      warehouseId: Number(whIdStr || 1),
      concurrentBuyers,
    });
  }

  async function handleCreateBackup(triggerSource: 'MANUAL' | 'SCHEDULED') {
    await postLaunchAction(`CREATE_BACKUP_${triggerSource}`, {
      action: 'CREATE_ENCRYPTED_BACKUP',
      triggerSource,
      notesFa: backupNoteFa,
    });
  }

  async function handleVerifyBackup(backupId: number) {
    await postLaunchAction(`VERIFY_BACKUP_${backupId}`, {
      action: 'VERIFY_BACKUP_INTEGRITY',
      backupId,
    });
  }

  async function handleDownloadBackup(backup: BackupSnapshotRecord) {
    const data = await postLaunchAction(`DOWNLOAD_BACKUP_${backup.id}`, {
      action: 'ISSUE_BACKUP_DOWNLOAD_TICKET',
      backupId: backup.id,
    });

    if (!data?.downloadUrl) return;

    try {
      const downloadRes = await fetch(data.downloadUrl, { cache: 'no-store' });
      if (!downloadRes.ok) {
        const errJson = await downloadRes.json().catch(() => null);
        notify(
          'error',
          errJson?.error || 'دانلود نسخه پشتیبان توسط گارد امنیتی مسدود شد.'
        );
        return;
      }

      const verifiedSha = downloadRes.headers.get('X-Backup-SHA256') || '';
      const blob = await downloadRes.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = backup.relativeFileName;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      notify(
        'success',
        `فایل رمزنگاری‌شده ${backup.relativeFileName} با تایید سرصفحه SHA-256 (${verifiedSha.slice(
          0,
          12
        )}...) با موفقیت دانلود شد.`
      );
    } catch {
      notify('error', 'خطا هنگام دریافت فایل رمزنگاری‌شده از سرور.');
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    await postLaunchAction('UPDATE_LAUNCH_SETTINGS', {
      action: 'UPDATE_LAUNCH_SETTINGS',
      settings: {
        storeBrandFa: settingsDraft.storeBrandFa,
        supportPhone: settingsDraft.supportPhone,
        supportEmail: settingsDraft.supportEmail,
        supportHoursFa: settingsDraft.supportHoursFa,
        storeAddressFa: settingsDraft.storeAddressFa,
        storePostalCode: settingsDraft.storePostalCode,
        enamadEnabled: settingsDraft.enamadEnabled,
        enamadCode: settingsDraft.enamadCode,
        enamadVerifyUrl: settingsDraft.enamadVerifyUrl,
        enamadDomain: settingsDraft.enamadDomain,
        samandehiEnabled: settingsDraft.samandehiEnabled,
        samandehiCode: settingsDraft.samandehiCode,
        samandehiVerifyUrl: settingsDraft.samandehiVerifyUrl,
        samandehiDomain: settingsDraft.samandehiDomain,
        liveChatEnabled: settingsDraft.liveChatEnabled,
        liveChatGreetingFa: settingsDraft.liveChatGreetingFa,
        whatsappEnabled: settingsDraft.whatsappEnabled,
        whatsappNumber: settingsDraft.whatsappNumber,
        telegramEnabled: settingsDraft.telegramEnabled,
        telegramHandle: settingsDraft.telegramHandle,
        backupAutoEnabled: settingsDraft.backupAutoEnabled,
        backupCronLabelFa: settingsDraft.backupCronLabelFa,
        backupRetentionDays: Number(settingsDraft.backupRetentionDays),
        backupStorageTarget: settingsDraft.backupStorageTarget,
      },
    });
  }

  async function handleSaveLegalPage(e: React.FormEvent) {
    e.preventDefault();
    await postLaunchAction('UPDATE_LEGAL_PAGE', {
      action: 'UPDATE_LEGAL_PAGE',
      page: {
        slug: legalDraft.slug,
        titleFa: legalDraft.titleFa,
        subtitleFa: legalDraft.subtitleFa,
        seoDescriptionFa: legalDraft.seoDescriptionFa,
        effectiveDateFa: legalDraft.effectiveDateFa,
        sectionsJson: legalDraft.sectionsJson,
      },
    });
  }

  async function handleUpdateInquiryStatus(
    inquiryId: number,
    status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED'
  ) {
    await postLaunchAction(`INQ_${inquiryId}_${status}`, {
      action: 'UPDATE_INQUIRY_STATUS',
      inquiryId,
      status,
    });
  }

  function handleCopyChecksum(backup: BackupSnapshotRecord) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(backup.sha256Checksum).catch(() => {});
    }
    setCopiedChecksumId(backup.id);
    setTimeout(() => setCopiedChecksumId(null), 1800);
  }

  const latestRun = launchOps.concurrencyRuns[0] ?? null;

  return (
    <section dir="rtl" className="space-y-6">
      {/* نوار کنترل بالایی و انتخابگر نقش RBAC */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-slate-900">
            مرکز عملیات لانچ، امنیت بکاپ و اعتماد فروشگاه (فصل ۱۰)
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            تست هم‌زمانی اتمیک موجودی، بکاپ رمزنگاری‌شده AES-256-GCM مختص مدیرکل، مدیریت
            اینماد/شامد، پشتیبانی آنلاین و انتشار ۵ صفحه قانونی SSR
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-slate-600">
            <UserCog className="w-4 h-4 text-slate-500 shrink-0" />
            <span className="whitespace-nowrap">نقش اپراتور تست:</span>
            <select
              value={actorUid}
              onChange={(e) => setActorUid(e.target.value)}
              className="px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {RBAC_OPERATORS.map((op) => (
                <option key={op.uid} value={op.uid}>
                  {op.labelFa}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={fetchLaunchOps}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>بروزرسانی</span>
          </button>
        </div>
      </div>

      {/* اعلان وضعیت عملیات */}
      {localBanner && (
        <div
          className={`flex items-start gap-2.5 p-4 rounded-xl border text-sm ${
            localBanner.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-red-50 text-red-900 border-red-200'
          }`}
        >
          {localBanner.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          )}
          <span className="leading-relaxed">{localBanner.text}</span>
        </div>
      )}

      {/* تب‌های ۳گانه فصل ۱۰ */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setSubTab('CONCURRENCY')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
            subTab === 'CONCURRENCY'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Activity className="w-4 h-4" />
          <span>تست هم‌زمانی اتمیک</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('BACKUPS')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
            subTab === 'BACKUPS'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <DatabaseBackup className="w-4 h-4" />
          <span>بکاپ رمزنگاری‌شده (AES-256)</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('TRUST_LEGAL')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
            subTab === 'TRUST_LEGAL'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>اینماد، پشتیبانی و صفحات قانونی</span>
        </button>
      </div>

      {/* تب ۱: تست هم‌زمانی اتمیک موجودی */}
      {subTab === 'CONCURRENCY' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700">
                    کالا و انبار هدف جهت آزمون قفل سطری (SELECT FOR UPDATE)
                  </label>
                  <select
                    value={selectedTargetKey}
                    onChange={(e) => setSelectedTargetKey(e.target.value)}
                    className="w-full px-3 py-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    {effectiveVariantOptions.map((opt) => (
                      <option
                        key={`${opt.id}:${opt.warehouseId}`}
                        value={`${opt.id}:${opt.warehouseId}`}
                      >
                        {opt.sku} — {opt.warehouseNameFa} (قابل فروش: {opt.sellable})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700">
                    تعداد خریداران هم‌زمان در لحظه (۵ تا ۳۰ درخواست موازی)
                  </label>
                  <div className="flex items-center gap-2">
                    {[10, 15, 20, 30].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setConcurrentBuyers(num)}
                        className={`px-3.5 py-2 text-xs font-mono tabular-nums font-semibold rounded-lg border transition-colors ${
                          concurrentBuyers === num
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {num}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleRunConcurrencyTest}
                disabled={busyAction !== null}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
              >
                <Play className="w-4 h-4" />
                <span>
                  {busyAction === 'RUN_CONCURRENCY_TEST'
                    ? 'در حال اجرای درخواست‌های هم‌زمان...'
                    : 'اجرای تست هم‌زمانی اتمیک'}
                </span>
              </button>
            </div>

            {latestRun && (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-200">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                  <div className="text-xs text-slate-500">فروش اضافه (Oversell)</div>
                  <div
                    className={`text-2xl font-bold font-mono tabular-nums ${
                      latestRun.oversellCount === 0
                        ? 'text-emerald-700'
                        : 'text-red-700'
                    }`}
                  >
                    {latestRun.oversellCount}
                  </div>
                  <div className="text-xs text-slate-600">
                    {latestRun.oversellCount === 0
                      ? 'تاییدشده: بدون کسری و فروش اضافه'
                      : 'هشدار: نشت موجودی'}
                  </div>
                </div>

                <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                  <div className="text-xs text-slate-500">رزرو موفق / موجودی اولیه</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                    {latestRun.grantedCount} / {latestRun.initialSellable}
                  </div>
                  <div className="text-xs text-slate-600">
                    از مجموع {latestRun.concurrentBuyers} خریدار هم‌زمان
                  </div>
                </div>

                <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                  <div className="text-xs text-slate-500">رد ایمن (ناموجود استاندارد)</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                    {latestRun.rejectedCount}
                  </div>
                  <div className="text-xs text-slate-600">
                    پیام استاندارد بدون افشای قفل سبد
                  </div>
                </div>

                <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                  <div className="text-xs text-slate-500">میانگین / بیشینه زمان قفل</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
                    {latestRun.avgLatencyMs}ms
                  </div>
                  <div className="text-xs text-slate-600 font-mono tabular-nums">
                    حداکثر: {latestRun.peakLatencyMs}ms
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* جدول تاریخچه تست‌های هم‌زمانی */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                تاریخچه آزمون‌های هم‌زمانی دیتابیس
              </h3>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {launchOps.concurrencyRuns.length} آزمون ثبت‌شده
              </span>
            </div>

            {launchOps.concurrencyRuns.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                هنوز آزمون هم‌زمانی اجرا نشده است. از دکمه بالا اولین آزمون را اجرا کنید.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4 font-semibold">کد آزمون</th>
                      <th className="py-3 px-4 font-semibold">کد کالا (SKU)</th>
                      <th className="py-3 px-4 font-semibold">خریداران موازی</th>
                      <th className="py-3 px-4 font-semibold">رزرو / رد</th>
                      <th className="py-3 px-4 font-semibold">Oversell</th>
                      <th className="py-3 px-4 font-semibold">تاخیر میانگین</th>
                      <th className="py-3 px-4 font-semibold">زمان اجرا (شمسی)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {launchOps.concurrencyRuns.map((run) => (
                      <tr key={run.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                          {run.runCode}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-700">
                          {run.sku}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-900">
                          {run.concurrentBuyers}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-700">
                          {run.grantedCount} موفق · {run.rejectedCount} رد
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums font-bold">
                          <span
                            className={
                              run.oversellCount === 0
                                ? 'text-emerald-700'
                                : 'text-red-700'
                            }
                          >
                            {run.oversellCount === 0 ? '0 (تایید)' : run.oversellCount}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-700">
                          {run.avgLatencyMs}ms
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-slate-500">
                          {formatJalaliDateTime(run.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* تب ۲: بکاپ خودکار و دانلود رمزنگاری‌شده AES-256-GCM */}
      {subTab === 'BACKUPS' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="flex-1 space-y-2">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Lock className="w-4 h-4 text-blue-600" />
                  <span>تولید نسخه پشتیبان رمزنگاری‌شده (AES-256-GCM + SHA-256)</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  فایل‌های پشتیبان صرفاً با کلید سمت سرور رمزنگاری شده، در دایرکتوری
                  قرنطینه‌شده ذخیره می‌شوند و دانلود آن‌ها منحصراً پس از تایید نقش «مدیرکل
                  (Super Admin)» و تطابق چک‌سام SHA-256 انجام می‌گیرد.
                </p>
                <input
                  type="text"
                  value={backupNoteFa}
                  onChange={(e) => setBackupNoteFa(e.target.value)}
                  placeholder="توضیح نسخه پشتیبان..."
                  className="w-full px-3.5 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCreateBackup('MANUAL')}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                >
                  <DatabaseBackup className="w-4 h-4" />
                  <span>
                    {busyAction === 'CREATE_BACKUP_MANUAL'
                      ? 'در حال رمزنگاری...'
                      : 'ایجاد بکاپ دستی رمزنگاری‌شده'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleCreateBackup('SCHEDULED')}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                >
                  <span>شبیه‌سازی اجرای بکاپ شبانه</span>
                </button>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600">
              <span>
                زمان‌بندی فعال:{' '}
                <strong className="text-slate-900">
                  {launchOps.settings.backupCronLabelFa}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                نگهداری: {launchOps.settings.backupRetentionDays} روز
              </span>
              <span aria-hidden="true">·</span>
              <span>
                مقصد:{' '}
                {launchOps.settings.backupStorageTarget === 'S3_ENCRYPTED_ARCHIVE'
                  ? 'آرشیو رمزنگاری‌شده S3'
                  : 'والیوم قرنطینه‌شده سرور'}
              </span>
            </div>
          </div>

          {/* جدول بکاپ‌های موجود */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                فهرست نسخه‌های پشتیبان رمزنگاری‌شده
              </h3>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {launchOps.backups.length} نسخه موجود
              </span>
            </div>

            {launchOps.backups.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                هنوز نسخه پشتیبانی ثبت نشده است.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4 font-semibold">کد نسخه</th>
                      <th className="py-3 px-4 font-semibold">الگوریتم و حجم</th>
                      <th className="py-3 px-4 font-semibold">چک‌سام SHA-256</th>
                      <th className="py-3 px-4 font-semibold">وضعیت اصالت</th>
                      <th className="py-3 px-4 font-semibold">زمان ایجاد (شمسی)</th>
                      <th className="py-3 px-4 font-semibold">عملیات امن</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {launchOps.backups.map((bkp) => (
                      <tr key={bkp.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-4">
                          <div className="font-mono font-semibold text-slate-900">
                            {bkp.backupCode}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {bkp.triggerSource === 'SCHEDULED'
                              ? 'زمان‌بندی خودکار'
                              : 'ایجاد دستی'}{' '}
                            · {bkp.createdByUid}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700">
                          <div>{bkp.encryptionAlgorithm}</div>
                          <div className="text-[11px] text-slate-500">
                            {formatBytesFa(bkp.sizeBytes)}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="font-mono text-[11px] text-slate-700"
                              dir="ltr"
                              title={bkp.sha256Checksum}
                            >
                              {bkp.sha256Checksum.slice(0, 16)}…
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyChecksum(bkp)}
                              aria-label="کپی چک‌سام SHA-256"
                              className="p-1 text-slate-500 hover:text-slate-900 rounded"
                            >
                              {copiedChecksumId === bkp.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`font-semibold ${
                              bkp.status === 'VERIFIED'
                                ? 'text-emerald-700'
                                : 'text-red-700'
                            }`}
                          >
                            {bkp.status === 'VERIFIED'
                              ? 'تاییدشده (GCM + SHA-256)'
                              : 'خطای یکپارچگی'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-slate-500">
                          {formatJalaliDateTime(bkp.createdAt)}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleVerifyBackup(bkp.id)}
                              disabled={busyAction !== null}
                              className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-md transition-colors whitespace-nowrap"
                            >
                              راستی‌آزمایی
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadBackup(bkp)}
                              disabled={busyAction !== null}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-slate-900 hover:bg-blue-600 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap"
                            >
                              <Download className="w-3 h-3" />
                              <span>دانلود امن</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* تب ۳: نمادهای اعتماد (اینماد/شامد)، پشتیبانی آنلاین و ویرایش ۵ صفحه قانونی SSR */}
      {subTab === 'TRUST_LEGAL' && (
        <div className="space-y-6">
          {/* فرم تنظیمات اینماد، شامد، پشتیبانی و سیاست بکاپ */}
          <form
            onSubmit={handleSaveSettings}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  تنظیمات نمادهای اعتماد (اینماد / شامد)، پشتیبانی و سیاست بکاپ
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  ذخیره‌سازی مستقیم در PostgreSQL — تغییرات فوراً در فوتر اعتماد و ویجت
                  پشتیبانی تمام صفحات اعمال می‌شوند.
                </p>
              </div>
              <button
                type="submit"
                disabled={busyAction !== null}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
              >
                <Save className="w-4 h-4" />
                <span>
                  {busyAction === 'UPDATE_LAUNCH_SETTINGS'
                    ? 'در حال ذخیره...'
                    : 'ذخیره تنظیمات در دیتابیس'}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              <div className="space-y-1">
                <label className="font-medium text-slate-700">تلفن پشتیبانی</label>
                <input
                  type="text"
                  dir="ltr"
                  value={settingsDraft.supportPhone}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, supportPhone: e.target.value }))
                  }
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg text-left"
                />
              </div>

              <div className="space-y-1">
                <label className="font-medium text-slate-700">ایمیل پشتیبانی</label>
                <input
                  type="email"
                  dir="ltr"
                  value={settingsDraft.supportEmail}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, supportEmail: e.target.value }))
                  }
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg text-left"
                />
              </div>

              <div className="space-y-1">
                <label className="font-medium text-slate-700">کد پستی ۱۰ رقمی فروشگاه</label>
                <input
                  type="text"
                  dir="ltr"
                  value={settingsDraft.storePostalCode}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, storePostalCode: e.target.value }))
                  }
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg text-left"
                />
              </div>

              <div className="space-y-1">
                <label className="font-medium text-slate-700">شماره واتساپ پشتیبانی</label>
                <input
                  type="text"
                  dir="ltr"
                  value={settingsDraft.whatsappNumber}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, whatsappNumber: e.target.value }))
                  }
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg text-left"
                />
              </div>

              <div className="space-y-1">
                <label className="font-medium text-slate-700">آیدی تلگرام پشتیبانی</label>
                <input
                  type="text"
                  dir="ltr"
                  value={settingsDraft.telegramHandle}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({ ...s, telegramHandle: e.target.value }))
                  }
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg text-left"
                />
              </div>

              <div className="space-y-1">
                <label className="font-medium text-slate-700">مدت نگهداری بکاپ (روز)</label>
                <input
                  type="number"
                  min={3}
                  max={365}
                  value={settingsDraft.backupRetentionDays}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({
                      ...s,
                      backupRetentionDays: Number(e.target.value || 14),
                    }))
                  }
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>

              <div className="space-y-1 md:col-span-2 lg:col-span-3">
                <label className="font-medium text-slate-700">پیام خوش‌آمدگویی چت آنلاین</label>
                <input
                  type="text"
                  value={settingsDraft.liveChatGreetingFa}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({
                      ...s,
                      liveChatGreetingFa: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            {/* بخش نمادهای اعتماد اینماد و شامد */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4 border-t border-slate-200 text-xs">
              <div className="space-y-3 p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">
                    نماد اعتماد الکترونیکی (اینماد)
                  </span>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settingsDraft.enamadEnabled}
                      onChange={(e) =>
                        setSettingsDraft((s) => ({
                          ...s,
                          enamadEnabled: e.target.checked,
                        }))
                      }
                    />
                    <span>فعال در فوتر</span>
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    value={settingsDraft.enamadCode}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({ ...s, enamadCode: e.target.value }))
                    }
                    placeholder="کد اینماد"
                    className="px-3 py-2 font-mono bg-white border border-slate-300 rounded-lg text-left"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={settingsDraft.enamadDomain}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({ ...s, enamadDomain: e.target.value }))
                    }
                    placeholder="دامنه"
                    className="px-3 py-2 font-mono bg-white border border-slate-300 rounded-lg text-left"
                  />
                </div>
                <input
                  type="url"
                  dir="ltr"
                  value={settingsDraft.enamadVerifyUrl}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({
                      ...s,
                      enamadVerifyUrl: e.target.value,
                    }))
                  }
                  placeholder="https://trustseal.enamad.ir/..."
                  className="w-full px-3 py-2 font-mono bg-white border border-slate-300 rounded-lg text-left"
                />
              </div>

              <div className="space-y-3 p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">
                    نشان ملی ثبت رسانه‌های دیجیتال (شامد)
                  </span>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settingsDraft.samandehiEnabled}
                      onChange={(e) =>
                        setSettingsDraft((s) => ({
                          ...s,
                          samandehiEnabled: e.target.checked,
                        }))
                      }
                    />
                    <span>فعال در فوتر</span>
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    value={settingsDraft.samandehiCode}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({
                        ...s,
                        samandehiCode: e.target.value,
                      }))
                    }
                    placeholder="کد شامد"
                    className="px-3 py-2 font-mono bg-white border border-slate-300 rounded-lg text-left"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={settingsDraft.samandehiDomain}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({
                        ...s,
                        samandehiDomain: e.target.value,
                      }))
                    }
                    placeholder="دامنه"
                    className="px-3 py-2 font-mono bg-white border border-slate-300 rounded-lg text-left"
                  />
                </div>
                <input
                  type="url"
                  dir="ltr"
                  value={settingsDraft.samandehiVerifyUrl}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({
                      ...s,
                      samandehiVerifyUrl: e.target.value,
                    }))
                  }
                  placeholder="https://logo.samandehi.ir/..."
                  className="w-full px-3 py-2 font-mono bg-white border border-slate-300 rounded-lg text-left"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 text-xs text-slate-700 pt-2">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsDraft.liveChatEnabled}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({
                      ...s,
                      liveChatEnabled: e.target.checked,
                    }))
                  }
                />
                <span>چت آنلاین فعال</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsDraft.whatsappEnabled}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({
                      ...s,
                      whatsappEnabled: e.target.checked,
                    }))
                  }
                />
                <span>دکمه واتساپ فعال</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsDraft.telegramEnabled}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({
                      ...s,
                      telegramEnabled: e.target.checked,
                    }))
                  }
                />
                <span>دکمه تلگرام فعال</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsDraft.backupAutoEnabled}
                  onChange={(e) =>
                    setSettingsDraft((s) => ({
                      ...s,
                      backupAutoEnabled: e.target.checked,
                    }))
                  }
                />
                <span>بکاپ شبانه خودکار فعال</span>
              </label>
            </div>
          </form>

          {/* ویرایشگر ۵ صفحه قانونی SSR */}
          <form
            onSubmit={handleSaveLegalPage}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  مدیریت محتوای ۵ صفحه قانونی عمومی (SSR)
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/${selectedLegalSlug}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>مشاهده صفحه زنده /{selectedLegalSlug}</span>
                </Link>
                <button
                  type="submit"
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-blue-600 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>انتشار تغییرات صفحه</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {LEGAL_PAGE_SLUGS.map((slug) => {
                const pg =
                  launchOps.legalPages.find((item) => item.slug === slug) ??
                  DEFAULT_LEGAL_PAGES[slug];
                return (
                  <button
                    key={slug}
                    type="button"
                    onClick={() => handleSelectLegalSlug(slug)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      selectedLegalSlug === slug
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {pg.titleFa}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1">
                <label className="font-medium text-slate-700">عنوان صفحه</label>
                <input
                  type="text"
                  value={legalDraft.titleFa}
                  onChange={(e) =>
                    setLegalDraft((prev) => ({ ...prev, titleFa: e.target.value }))
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="space-y-1">
                <label className="font-medium text-slate-700">تاریخ بازنگری شمسی</label>
                <input
                  type="text"
                  value={legalDraft.effectiveDateFa}
                  onChange={(e) =>
                    setLegalDraft((prev) => ({
                      ...prev,
                      effectiveDateFa: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
                />
              </div>

              <div className="space-y-1 md:col-span-2">
                <label className="font-medium text-slate-700">زیرعنوان صفحه</label>
                <input
                  type="text"
                  value={legalDraft.subtitleFa}
                  onChange={(e) =>
                    setLegalDraft((prev) => ({
                      ...prev,
                      subtitleFa: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              {legalDraft.sectionsJson[0] && (
                <div className="space-y-2 md:col-span-2 pt-2 border-t border-slate-100">
                  <label className="font-medium text-slate-700">
                    متن بند نخست ({legalDraft.sectionsJson[0].headingFa})
                  </label>
                  <textarea
                    rows={4}
                    value={legalDraft.sectionsJson[0].bodyFa}
                    onChange={(e) =>
                      setLegalDraft((prev) => ({
                        ...prev,
                        sectionsJson: prev.sectionsJson.map((sec, idx) =>
                          idx === 0 ? { ...sec, bodyFa: e.target.value } : sec
                        ),
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg leading-relaxed"
                  />
                </div>
              )}
            </div>
          </form>

          {/* صندوق پیام‌های پشتیبانی مشتریان */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-blue-600" />
                <h3 className="text-sm font-bold text-slate-900">
                  صندوق پیام‌های پشتیبانی آنلاین و فرم تماس با ما
                </h3>
              </div>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {formatToman(launchOps.supportInquiries.length)} تیکت
              </span>
            </div>

            {launchOps.supportInquiries.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                هنوز پیام پشتیبانی ثبت نشده است.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {launchOps.supportInquiries.map((inq) => {
                  const st = INQUIRY_STATUS_FA[inq.status] ?? {
                    label: inq.status,
                    tone: 'text-slate-700',
                  };
                  return (
                    <div
                      key={inq.id}
                      className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-semibold text-slate-900">
                            {inq.ticketCode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-slate-800">
                            {inq.customerNameFa}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-slate-600" dir="ltr">
                            {inq.customerPhone}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className={`font-semibold ${st.tone}`}>{st.label}</span>
                        </div>
                        <div className="text-sm font-semibold text-slate-900">
                          {inq.subjectFa}
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
                          {inq.messageFa}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {(['OPEN', 'IN_PROGRESS', 'RESOLVED'] as const).map((nextSt) => (
                          <button
                            key={nextSt}
                            type="button"
                            onClick={() => handleUpdateInquiryStatus(inq.id, nextSt)}
                            disabled={busyAction !== null || inq.status === nextSt}
                            className={`px-2.5 py-1.5 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap ${
                              inq.status === nextSt
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            {INQUIRY_STATUS_FA[nextSt].label}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
