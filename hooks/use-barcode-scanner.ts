'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { normalizePersianDigits } from '../lib/validators/iranian-zod.ts';

export interface BarcodeScanEvent {
  code: string;
  source: 'HARDWARE_SCANNER' | 'SIMULATED_BURST';
  interKeyAvgMs: number;
  scannedAtIso: string;
}

/**
 * هوک اختصاصی بارکدخوان پنل انبارداری (فصل ۴)
 * - تشخیص خودکار بارکدخوان‌های سخت‌افزاری USB/Bluetooth (Keyboard Wedge) بدون نیاز به فوکوس موس روی فیلد ورودی
 * - تمایز بین تایپ انسانی و اسکن بارکدخوان بر اساس میانگین فاصله زمانی کلیدها (< 38ms)
 * - دارای شبیه‌ساز اسکن لیزری سریع (Simulated Burst Scan) برای تست آنی در مرورگر
 */
export function useBarcodeScanner(options: {
  enabled?: boolean;
  minLength?: number;
  maxInterKeyMs?: number;
  onScan: (event: BarcodeScanEvent) => void;
}) {
  const {
    enabled = true,
    minLength = 5,
    maxInterKeyMs = 38,
    onScan,
  } = options;

  const [lastScanEvent, setLastScanEvent] = useState<BarcodeScanEvent | null>(
    null
  );

  const bufferRef = useRef<string>('');
  const timestampsRef = useRef<number[]>([]);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onScanRef = useRef(onScan);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // اگر کاربر داخل input یا textarea در حال تایپ معمولی است، فقط در صورتی که سرعت بارکدخوان باشد مداخله کن
      const target = e.target as HTMLElement | null;
      const isFormField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT');

      const now = performance.now();
      const prevTimestamps = timestampsRef.current;
      const lastTime =
        prevTimestamps.length > 0
          ? prevTimestamps[prevTimestamps.length - 1]
          : now;
      const delta = now - lastTime;

      if (delta > maxInterKeyMs * 2.5) {
        bufferRef.current = '';
        timestampsRef.current = [];
      }

      if (e.key === 'Enter') {
        const rawCandidate = bufferRef.current.trim();
        if (rawCandidate.length >= minLength && timestampsRef.current.length >= minLength) {
          const intervals: number[] = [];
          for (let i = 1; i < timestampsRef.current.length; i++) {
            intervals.push(timestampsRef.current[i] - timestampsRef.current[i - 1]);
          }
          const avgMs =
            intervals.length > 0
              ? Math.round(
                  intervals.reduce((a, b) => a + b, 0) / intervals.length
                )
              : 12;

          if (avgMs <= maxInterKeyMs) {
            if (isFormField) {
              e.preventDefault();
            }
            const normalizedCode = normalizePersianDigits(rawCandidate)
              .toUpperCase()
              .replace(/\s+/g, '');
            const scanEvt: BarcodeScanEvent = {
              code: normalizedCode,
              source: 'HARDWARE_SCANNER',
              interKeyAvgMs: avgMs,
              scannedAtIso: new Date().toISOString(),
            };
            setLastScanEvent(scanEvt);
            onScanRef.current(scanEvt);
          }
        }
        bufferRef.current = '';
        timestampsRef.current = [];
        return;
      }

      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        bufferRef.current += e.key;
        timestampsRef.current.push(now);

        if (resetTimerRef.current) {
          clearTimeout(resetTimerRef.current);
        }
        resetTimerRef.current = setTimeout(() => {
          bufferRef.current = '';
          timestampsRef.current = [];
        }, 180);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
      }
    };
  }, [enabled, minLength, maxInterKeyMs]);

  const triggerSimulatedBurstScan = useCallback((rawBarcode: string) => {
    const normalizedCode = normalizePersianDigits(rawBarcode)
      .toUpperCase()
      .trim();
    if (!normalizedCode) return;

    const scanEvt: BarcodeScanEvent = {
      code: normalizedCode,
      source: 'SIMULATED_BURST',
      interKeyAvgMs: 9, // شبیه‌سازی سرعت بارکدخوان لیزری (9ms بین هر کاراکتر)
      scannedAtIso: new Date().toISOString(),
    };
    setLastScanEvent(scanEvt);
    onScanRef.current(scanEvt);
  }, []);

  return {
    isListeningHardware: enabled,
    lastScanEvent,
    triggerSimulatedBurstScan,
  };
}
