/**
 * Builds the Kandha Covering sales workbook (.xlsx) entirely in JavaScript.
 * Uses xlsx-js-style (SheetJS fork with cell styling support).
 *
 * Sheet 1 "Sales Summary": shop name, from/to date, bill count, total sales.
 * Sheet 2 "Sales Details": one row per item with Bill No, Date, Time,
 *          Item Name, Quantity, Rate, Total, followed by a total row.
 */
import XLSX from 'xlsx-js-style';
import type { Bill } from '../data/salesStore';
import { sumMoney } from '../data/salesStore';
import { excelSerial, excelTimeFraction, fromDateKey } from '../utils/format';

export const SHOP_NAME = 'Kandha Covering';
export const EXPORT_FILE_PREFIX = 'Kandha_Covering_Sales';
export const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export const INR_FORMAT = '"₹"#,##0.00';
export const DATE_FORMAT = 'dd-mm-yyyy';
export const TIME_FORMAT = 'hh:mm AM/PM';
export const DATETIME_FORMAT = 'dd-mm-yyyy hh:mm AM/PM';

export function exportFileName(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${EXPORT_FILE_PREFIX}_${y}-${m}-${d}.xlsx`;
}

const thin = { style: 'thin', color: { rgb: 'BFBFBF' } };
const border = { top: thin, bottom: thin, left: thin, right: thin };
const headerStyle = {
  font: { bold: true, color: { rgb: 'FFFFFF' } },
  fill: { patternType: 'solid', fgColor: { rgb: '0B5D4B' } },
  alignment: { horizontal: 'center', vertical: 'center' },
  border,
};
const labelStyle = { font: { bold: true }, border };
const cellStyle = { border };

type Cell = { v: any; t: string; s?: any; z?: string; f?: string };

const str = (v: string, s: any = cellStyle): Cell => ({ v, t: 's', s });
const num = (v: number, fmt?: string, s: any = cellStyle): Cell => ({
  v,
  t: 'n',
  z: fmt,
  s: fmt ? { ...s, numFmt: fmt } : s,
});

export interface WorkbookSummary {
  billCount: number;
  itemRowCount: number;
  totalSales: number;
}

export function buildSalesWorkbook(
  bills: Bill[],
  fromKey: string,
  toKey: string,
  generatedAt: Date = new Date(),
): { workbook: any; summary: WorkbookSummary } {
  const sorted = [...bills].sort((a, b) => a.createdAt - b.createdAt);
  const totalSales = sumMoney(sorted.map(b => b.totalAmount));

  // ---------------- Sheet 1: Sales Summary
  const titleStyle = { font: { bold: true, sz: 14, color: { rgb: '0B5D4B' } } };
  const summaryRows: Cell[][] = [
    [str('KANDHA COVERING - SALES SUMMARY', titleStyle), str('', {})],
    [str('', {}), str('', {})],
    [str('Shop Name', labelStyle), str(SHOP_NAME)],
    [
      str('From Date', labelStyle),
      num(excelSerial(fromDateKey(fromKey)), DATE_FORMAT, {
        ...cellStyle,
        alignment: { horizontal: 'left' },
      }),
    ],
    [
      str('To Date', labelStyle),
      num(excelSerial(fromDateKey(toKey)), DATE_FORMAT, {
        ...cellStyle,
        alignment: { horizontal: 'left' },
      }),
    ],
    [
      str('Total Number of Bills', labelStyle),
      num(sorted.length, '0', {
        ...cellStyle,
        alignment: { horizontal: 'left' },
      }),
    ],
    [
      str('Total Sales Amount', labelStyle),
      num(totalSales, INR_FORMAT, {
        ...cellStyle,
        font: { bold: true },
        alignment: { horizontal: 'left' },
      }),
    ],
    [
      str('Generated On', labelStyle),
      num(excelSerial(generatedAt, true), DATETIME_FORMAT, {
        ...cellStyle,
        alignment: { horizontal: 'left' },
      }),
    ],
  ];
  const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
  summarySheet['!cols'] = [{ wch: 26 }, { wch: 28 }];
  summarySheet['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 1 } }];

  // ---------------- Sheet 2: Sales Details
  const headers = [
    'Bill No',
    'Date',
    'Time',
    'Item Name',
    'Quantity',
    'Rate',
    'Total',
  ];
  const detailRows: Cell[][] = [headers.map(h => str(h, headerStyle))];
  for (const bill of sorted) {
    const created = new Date(bill.createdAt);
    for (const item of bill.items) {
      detailRows.push([
        str(bill.billNo),
        num(excelSerial(created), DATE_FORMAT),
        num(excelTimeFraction(created), TIME_FORMAT),
        str(item.name),
        num(item.quantity, '0.###'),
        num(item.rate, INR_FORMAT),
        num(item.total, INR_FORMAT),
      ]);
    }
  }
  const itemRowCount = detailRows.length - 1;
  const totalStyle = {
    font: { bold: true },
    fill: { patternType: 'solid', fgColor: { rgb: 'E8F3EF' } },
    border,
  };
  const totalCell: Cell = {
    v: totalSales,
    t: 'n',
    z: INR_FORMAT,
    s: { ...totalStyle, numFmt: INR_FORMAT },
  };
  if (itemRowCount > 0) {
    totalCell.f = `SUM(G2:G${itemRowCount + 1})`;
  }
  detailRows.push([
    str('', totalStyle),
    str('', totalStyle),
    str('', totalStyle),
    str('', totalStyle),
    str('', totalStyle),
    str('Total Sales', totalStyle),
    totalCell,
  ]);
  const detailSheet = XLSX.utils.aoa_to_sheet(detailRows);
  detailSheet['!cols'] = [
    { wch: 16 },
    { wch: 12 },
    { wch: 11 },
    { wch: 32 },
    { wch: 10 },
    { wch: 14 },
    { wch: 16 },
  ];
  if (itemRowCount > 0) {
    detailSheet['!autofilter'] = { ref: `A1:G${itemRowCount + 1}` };
  }

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Sales Summary');
  XLSX.utils.book_append_sheet(workbook, detailSheet, 'Sales Details');
  workbook.Props = {
    Title: 'Kandha Covering Sales',
    Author: SHOP_NAME,
    CreatedDate: generatedAt,
  };

  return {
    workbook,
    summary: { billCount: sorted.length, itemRowCount, totalSales },
  };
}

export function workbookToBase64(workbook: any): string {
  return XLSX.write(workbook, {
    bookType: 'xlsx',
    type: 'base64',
    compression: true,
  });
}

export function base64ByteLength(b64: string): number {
  const len = b64.replace(/\s/g, '').length;
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.floor((len * 3) / 4) - padding;
}
