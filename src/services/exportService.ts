/**
 * Excel export workflow + safe removal of exported records.
 *
 * Safety rules enforced here:
 *  - Records are never removed as part of export. Removal is a separate call
 *    that the UI makes only after the user explicitly confirms.
 *  - Removal requires a successful export outcome AND a re-check that the saved
 *    file still exists with the expected size.
 *  - Only the bills that were written to the file AND fall inside the selected
 *    date range are removed. Nothing else is touched.
 *  - If export fails for any reason, all records stay saved.
 */
import Native from '../native/NativeKandha';
import {
  Bill,
  getBillsInRange,
  markExported,
  removeBillsInRange,
} from '../data/salesStore';
import {
  XLSX_MIME,
  base64ByteLength,
  buildSalesWorkbook,
  exportFileName,
  workbookToBase64,
} from './excelBuilder';

export type ExportFailureCode =
  | 'NO_RECORDS'
  | 'CANCELLED'
  | 'ENOSPC'
  | 'FAILED';

export interface ExportSuccess {
  ok: true;
  fromKey: string;
  toKey: string;
  fileName: string;
  uri: string;
  location: string;
  writtenBytes: number;
  billIds: string[];
  billCount: number;
  totalAmount: number;
  exportedAt: number;
}

export interface ExportFailure {
  ok: false;
  code: ExportFailureCode;
  message: string;
}

export type ExportOutcome = ExportSuccess | ExportFailure;

export interface ExportDeps {
  saveDocument: typeof Native.saveDocument;
  getDocumentSize: typeof Native.getDocumentSize;
}

const defaultDeps = (): ExportDeps => ({
  saveDocument: (...args) => Native.saveDocument(...args),
  getDocumentSize: (...args) => Native.getDocumentSize(...args),
});

function errorCode(e: any): string {
  return String(e?.code ?? e?.userInfo?.code ?? '');
}

function looksLikeNoSpace(e: any): boolean {
  const code = errorCode(e);
  const msg = String(e?.message ?? '');
  return code === 'ENOSPC' || /ENOSPC|no space left/i.test(msg);
}

export async function exportSalesToExcel(
  fromKey: string,
  toKey: string,
  now: Date = new Date(),
  deps: ExportDeps = defaultDeps(),
): Promise<ExportOutcome> {
  const lo = fromKey <= toKey ? fromKey : toKey;
  const hi = fromKey <= toKey ? toKey : fromKey;
  // Snapshot: exactly these bills go into the file (and may later be removed).
  const selected: Bill[] = getBillsInRange(lo, hi);
  if (!selected.length) {
    return {
      ok: false,
      code: 'NO_RECORDS',
      message: 'No bills found in the selected date range.',
    };
  }

  let base64: string;
  let totalAmount: number;
  try {
    const { workbook, summary } = buildSalesWorkbook(selected, lo, hi, now);
    base64 = workbookToBase64(workbook);
    totalAmount = summary.totalSales;
  } catch (e: any) {
    return {
      ok: false,
      code: looksLikeNoSpace(e) ? 'ENOSPC' : 'FAILED',
      message: `Could not create the Excel file: ${e?.message ?? e}`,
    };
  }

  const fileName = exportFileName(now);
  try {
    const saved = await deps.saveDocument(fileName, XLSX_MIME, base64);
    const expected = base64ByteLength(base64);
    if (saved.writtenBytes !== expected) {
      return {
        ok: false,
        code: 'FAILED',
        message: 'The Excel file was not written completely.',
      };
    }
    return {
      ok: true,
      fromKey: lo,
      toKey: hi,
      fileName: saved.displayName || fileName,
      uri: saved.uri,
      location: saved.location,
      writtenBytes: expected,
      billIds: selected.map(b => b.id),
      billCount: selected.length,
      totalAmount,
      exportedAt: now.getTime(),
    };
  } catch (e: any) {
    if (errorCode(e) === 'CANCELLED') {
      return {
        ok: false,
        code: 'CANCELLED',
        message: 'Saving was cancelled. No records were changed.',
      };
    }
    if (looksLikeNoSpace(e)) {
      return {
        ok: false,
        code: 'ENOSPC',
        message:
          'Not enough storage space to save the Excel file. All records are kept.',
      };
    }
    return {
      ok: false,
      code: 'FAILED',
      message: `Saving the Excel file failed: ${
        e?.message ?? e
      }. All records are kept.`,
    };
  }
}

/** Marks the exported bills (keeps them saved). Used for "No, Keep Records". */
export async function keepExportedRecords(
  outcome: ExportSuccess,
): Promise<number> {
  try {
    return await markExported(outcome.billIds, outcome.exportedAt);
  } catch {
    return 0; // marking is cosmetic; the bills stay saved either way
  }
}

export type RemoveResult =
  | { ok: true; removed: number }
  | { ok: false; message: string };

/**
 * Removes the exported records after verifying the export. Call ONLY after the
 * user confirmed "Yes, Remove Records".
 */
export async function removeExportedRecords(
  outcome: ExportOutcome | null | undefined,
  deps: Pick<ExportDeps, 'getDocumentSize'> = defaultDeps(),
): Promise<RemoveResult> {
  if (!outcome || !outcome.ok || !outcome.uri || !outcome.billIds.length) {
    return {
      ok: false,
      message: 'Excel export was not completed. Records were not removed.',
    };
  }
  let size: number;
  try {
    size = await deps.getDocumentSize(outcome.uri);
  } catch {
    return {
      ok: false,
      message:
        'The exported Excel file could not be found. Records were not removed.',
    };
  }
  // -1 = provider does not report size; the write itself was already verified byte-for-byte.
  if (size !== -1 && size < outcome.writtenBytes) {
    return {
      ok: false,
      message:
        'The exported Excel file looks incomplete. Records were not removed.',
    };
  }
  try {
    const removed = await removeBillsInRange(
      outcome.billIds,
      outcome.fromKey,
      outcome.toKey,
    );
    return { ok: true, removed };
  } catch (e: any) {
    return {
      ok: false,
      message: `Records could not be removed: ${
        e?.message ?? e
      }. All records are still saved.`,
    };
  }
}
