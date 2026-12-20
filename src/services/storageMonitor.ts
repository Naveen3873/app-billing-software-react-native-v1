/**
 * Storage monitoring.
 *
 * Shows the "Storage Space Full!" warning when EITHER
 *   - the phone's free space is critically low, or
 *   - the app's saved billing data has grown past APP_DATA_LIMIT_BYTES,
 * or when a save/export fails because there is no space left.
 *
 * This service only READS storage information. It never deletes the Android
 * cache or any file.
 */
import Native from '../native/NativeKandha';

export const STORAGE_FULL_MESSAGE =
  'Storage Space Full! Please export your sales records to Excel and then clear the stored billing data to free up space.';

/** Below this amount of free phone space the warning is shown. */
export const CRITICAL_FREE_BYTES = 200 * 1024 * 1024; // 200 MB
/** ... or below this fraction of total space, whichever is smaller. */
export const CRITICAL_FREE_RATIO = 0.02;
/** App billing data size at which the warning is shown (about 150,000+ bills). */
export const APP_DATA_LIMIT_BYTES = 100 * 1024 * 1024; // 100 MB
/** After "Cancel", do not show the automatic warning again for this long. */
export const SNOOZE_MS = 15 * 60 * 1000;
export const CHECK_INTERVAL_MS = 2 * 60 * 1000;

export type StorageReason = 'phone-full' | 'app-data-full' | null;

export interface StorageStatus {
  freeBytes: number;
  totalBytes: number;
  /** size of the saved billing data (database) */
  appDataBytes: number;
  billCount: number;
  critical: boolean;
  reason: StorageReason;
  /** 0..1 share of APP_DATA_LIMIT_BYTES used */
  appDataUsage: number;
}

export function isCritical(freeBytes: number, totalBytes: number): boolean {
  if (!Number.isFinite(freeBytes) || freeBytes < 0) {
    return false;
  }
  const ratioLimit =
    totalBytes > 0 ? totalBytes * CRITICAL_FREE_RATIO : CRITICAL_FREE_BYTES;
  return freeBytes < Math.min(CRITICAL_FREE_BYTES, ratioLimit);
}

export function evaluate(
  freeBytes: number,
  totalBytes: number,
  appDataBytes: number,
): { critical: boolean; reason: StorageReason } {
  if (isCritical(freeBytes, totalBytes)) {
    return { critical: true, reason: 'phone-full' };
  }
  if (appDataBytes >= APP_DATA_LIMIT_BYTES) {
    return { critical: true, reason: 'app-data-full' };
  }
  return { critical: false, reason: null };
}

let snoozeUntil = 0;
let simulateLow = false;

export function snoozeWarning(now: number = Date.now()) {
  snoozeUntil = now + SNOOZE_MS;
}

export function isSnoozed(now: number = Date.now()): boolean {
  return now < snoozeUntil;
}

/** Debug builds only: lets you test the warning workflow without filling the phone. */
export function setSimulateLowStorage(on: boolean) {
  simulateLow = on;
  snoozeUntil = 0;
}

export function isSimulatingLowStorage(): boolean {
  return simulateLow;
}

export async function checkStorage(): Promise<StorageStatus | null> {
  try {
    const info = await Native.getStorageInfo();
    let appDataBytes = 0;
    let billCount = 0;
    try {
      const db = await Native.dbGetInfo();
      appDataBytes = db.sizeBytes;
      billCount = db.billCount;
    } catch {
      // database size unknown; phone space check still works
    }
    const freeBytes = simulateLow
      ? Math.min(info.freeBytes, 50 * 1024 * 1024)
      : info.freeBytes;
    const { critical, reason } = evaluate(
      freeBytes,
      info.totalBytes,
      appDataBytes,
    );
    return {
      freeBytes,
      totalBytes: info.totalBytes,
      appDataBytes,
      billCount,
      critical,
      reason,
      appDataUsage: Math.min(1, appDataBytes / APP_DATA_LIMIT_BYTES),
    };
  } catch {
    return null;
  }
}
