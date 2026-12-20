/**
 * @jest-environment node
 */
/// <reference types="node" />
import fs from 'fs';
import os from 'os';
import path from 'path';
import XLSX from 'xlsx-js-style';
import Native from '../src/native/NativeKandha';
import * as store from '../src/data/salesStore';
import { FakeDisk } from '../testUtils/fakeDb';
import {
  base64ByteLength,
  buildSalesWorkbook,
  exportFileName,
  INR_FORMAT,
  workbookToBase64,
} from '../src/services/excelBuilder';
import {
  exportSalesToExcel,
  keepExportedRecords,
  removeExportedRecords,
} from '../src/services/exportService';

const mockNative = Native as jest.Mocked<typeof Native>;
const at = (y: number, m: number, d: number, h = 10, min = 0) =>
  new Date(y, m - 1, d, h, min);
const item = (name: string, quantity: number, rate: number) =>
  store.makeItem({ name, quantity, rate });

/** Fake SAF provider: "saves" by keeping the bytes. */
let savedFiles: Record<string, Buffer>;
function installWorkingProvider() {
  mockNative.saveDocument.mockImplementation(async (fileName, _mime, b64) => {
    const uri = `content://com.android.externalstorage.documents/document/primary%3ADownload%2F${fileName}`;
    savedFiles[uri] = Buffer.from(b64, 'base64');
    return {
      uri,
      displayName: fileName,
      location: `Internal storage/Download/${fileName}`,
      sizeBytes: savedFiles[uri].length,
      writtenBytes: savedFiles[uri].length,
    };
  });
  mockNative.getDocumentSize.mockImplementation(async uri => {
    if (!savedFiles[uri]) {
      throw Object.assign(new Error('not found'), { code: 'NOT_FOUND' });
    }
    return savedFiles[uri].length;
  });
}

async function seed() {
  await store.addBill(
    [item('Mobile cover', 2, 150), item('Screen guard', 1, 99.5)],
    at(2026, 11, 17, 11, 5),
  );
  await store.addBill([item('Back case', 1, 250)], at(2026, 11, 18, 15, 45));
  await store.addBill([item('Charger cover', 3, 40)], at(2026, 11, 19, 18, 20));
  await store.addBill([item('Pouch', 1, 75)], at(2026, 11, 20, 9, 0));
}

beforeEach(async () => {
  store.__resetForTests();
  await store.openStore(new FakeDisk());
  savedFiles = {};
  jest.clearAllMocks();
  installWorkingProvider();
});

describe('Excel workbook structure', () => {
  test('file name format', async () => {
    expect(exportFileName(at(2026, 11, 20))).toBe(
      'Kandha_Covering_Sales_2026-11-20.xlsx',
    );
  });

  test('summary + details sheets, headings, formats, widths, totals', async () => {
    await seed();
    const bills = store.getBillsInRange('2026-11-17', '2026-11-19');
    const { workbook, summary } = buildSalesWorkbook(
      bills,
      '2026-11-17',
      '2026-11-19',
      at(2026, 11, 20, 12),
    );
    const b64 = workbookToBase64(workbook);
    const file = path.join(os.tmpdir(), 'kc_test.xlsx');
    fs.writeFileSync(file, Buffer.from(b64, 'base64'));
    expect(base64ByteLength(b64)).toBe(fs.statSync(file).size);

    const wb = XLSX.read(fs.readFileSync(file), {
      cellStyles: true,
      cellNF: true,
    });
    expect(wb.SheetNames).toEqual(['Sales Summary', 'Sales Details']);

    const s1 = wb.Sheets['Sales Summary'];
    expect(s1.A3.v).toBe('Shop Name');
    expect(s1.B3.v).toBe('Kandha Covering');
    expect(s1.A4.v).toBe('From Date');
    expect(s1.B4.z).toBe('dd-mm-yyyy');
    expect(XLSX.SSF.format(s1.B4.z, s1.B4.v)).toBe('17-11-2026');
    expect(XLSX.SSF.format(s1.B5.z, s1.B5.v)).toBe('19-11-2026');
    expect(s1.A6.v).toBe('Total Number of Bills');
    expect(s1.B6.v).toBe(3);
    expect(s1.A7.v).toBe('Total Sales Amount');
    expect(s1.B7.v).toBe(769.5);
    expect(s1.B7.z).toBe(INR_FORMAT);
    expect(XLSX.SSF.format(s1.B7.z, s1.B7.v)).toBe('₹769.50');

    const s2 = wb.Sheets['Sales Details'];
    const rows: any[][] = XLSX.utils.sheet_to_json(s2, {
      header: 1,
      raw: true,
    });
    expect(rows[0]).toEqual([
      'Bill No',
      'Date',
      'Time',
      'Item Name',
      'Quantity',
      'Rate',
      'Total',
    ]);
    expect(rows).toHaveLength(1 + 4 + 1); // header + 4 item rows + total row
    expect(rows[1][0]).toBe('KC-261117-001');
    expect(rows[1][3]).toBe('Mobile cover');
    expect(rows[1][4]).toBe(2);
    expect(rows[1][5]).toBe(150);
    expect(rows[1][6]).toBe(300);
    expect(XLSX.SSF.format(s2.B2.z, s2.B2.v)).toBe('17-11-2026');
    expect(XLSX.SSF.format(s2.C2.z, s2.C2.v)).toBe('11:05 AM');
    expect(XLSX.SSF.format(s2.C4.z, s2.C4.v)).toBe('03:45 PM');
    expect(s2.G2.z).toBe(INR_FORMAT);
    expect(rows[5][5]).toBe('Total Sales');
    expect(s2.G6.f).toBe('SUM(G2:G5)');
    expect(s2.G6.v).toBe(769.5);
    expect(summary).toEqual({
      billCount: 3,
      itemRowCount: 4,
      totalSales: 769.5,
    });

    // bold headings + column widths written into the file
    const raw = XLSX.read(fs.readFileSync(file), {
      type: 'buffer',
      bookFiles: true,
    } as any) as any;
    const stylesXml: string = raw.files['xl/styles.xml'].content.toString();
    expect(stylesXml).toMatch(/<b\/>|<b val="1"\/>/);
    expect(stylesXml).toContain('&quot;₹&quot;#,##0.00');
    const sheet2Xml: string =
      raw.files['xl/worksheets/sheet2.xml'].content.toString();
    expect(sheet2Xml).toMatch(/<col [^>]*width="/);
  });
});

describe('export workflow safety', () => {
  test('success: writes only selected range, records stay until user decides', async () => {
    await seed();
    const outcome = await exportSalesToExcel(
      '2026-11-18',
      '2026-11-19',
      at(2026, 11, 20),
    );
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) {
      return;
    }
    expect(mockNative.saveDocument).toHaveBeenCalledWith(
      'Kandha_Covering_Sales_2026-11-20.xlsx',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      expect.any(String),
    );
    expect(outcome.billCount).toBe(2);
    expect(outcome.location).toBe(
      'Internal storage/Download/Kandha_Covering_Sales_2026-11-20.xlsx',
    );
    expect(store.getBills()).toHaveLength(4); // nothing removed by exporting
  });

  test('"Yes, Remove Records" removes only exported records in range', async () => {
    await seed();
    const outcome = await exportSalesToExcel(
      '2026-11-18',
      '2026-11-19',
      at(2026, 11, 20),
    );
    // a bill added after the export (same range) must not be removed
    const late = await store.addBill(
      [item('Late', 1, 5)],
      at(2026, 11, 19, 20),
    );
    const result = await removeExportedRecords(outcome);
    expect(result).toEqual({ ok: true, removed: 2 });
    const left = store
      .getBills()
      .map(b => b.dateKey)
      .sort();
    expect(left).toEqual(['2026-11-17', '2026-11-19', '2026-11-20']);
    expect(store.getBill(late.id)).toBeDefined();
    expect(store.getDaySummary('2026-11-18').billCount).toBe(0);
    expect(store.getDaySummary('2026-11-20').totalSales).toBe(75);
  });

  test('"No, Keep Records" keeps everything and marks exported', async () => {
    await seed();
    const outcome = await exportSalesToExcel(
      '2026-11-17',
      '2026-11-20',
      at(2026, 11, 20),
    );
    if (!outcome.ok) {
      throw new Error('expected success');
    }
    expect(await keepExportedRecords(outcome)).toBe(4);
    expect(store.getBills()).toHaveLength(4);
    expect(store.countUnexported()).toBe(0);
  });

  test('write failure: all records retained, removal refused', async () => {
    await seed();
    mockNative.saveDocument.mockRejectedValueOnce(
      Object.assign(new Error('I/O error'), { code: 'WRITE_FAILED' }),
    );
    const outcome = await exportSalesToExcel('2026-11-17', '2026-11-20');
    expect(outcome).toMatchObject({ ok: false, code: 'FAILED' });
    expect(await removeExportedRecords(outcome)).toMatchObject({ ok: false });
    expect(store.getBills()).toHaveLength(4);
  });

  test('insufficient storage: reported as ENOSPC, records retained', async () => {
    await seed();
    mockNative.saveDocument.mockRejectedValueOnce(
      Object.assign(
        new Error('write failed: ENOSPC (No space left on device)'),
        { code: 'ENOSPC' },
      ),
    );
    const outcome = await exportSalesToExcel('2026-11-17', '2026-11-20');
    expect(outcome).toMatchObject({ ok: false, code: 'ENOSPC' });
    expect(store.getBills()).toHaveLength(4);
  });

  test('user cancels the save dialog: records retained', async () => {
    await seed();
    mockNative.saveDocument.mockRejectedValueOnce(
      Object.assign(new Error('cancel'), { code: 'CANCELLED' }),
    );
    const outcome = await exportSalesToExcel('2026-11-17', '2026-11-20');
    expect(outcome).toMatchObject({ ok: false, code: 'CANCELLED' });
    expect(store.getBills()).toHaveLength(4);
  });

  test('incomplete write is treated as failure', async () => {
    await seed();
    mockNative.saveDocument.mockResolvedValueOnce({
      uri: 'content://x/1',
      displayName: 'a.xlsx',
      location: 'x',
      sizeBytes: 10,
      writtenBytes: 10,
    });
    const outcome = await exportSalesToExcel('2026-11-17', '2026-11-20');
    expect(outcome).toMatchObject({ ok: false, code: 'FAILED' });
    expect(store.getBills()).toHaveLength(4);
  });

  test('removal refused if the saved file is gone or truncated', async () => {
    await seed();
    const outcome = await exportSalesToExcel('2026-11-17', '2026-11-20');
    if (!outcome.ok) {
      throw new Error('expected success');
    }
    const uri = outcome.uri;
    savedFiles[uri] = savedFiles[uri].subarray(0, 100);
    expect(await removeExportedRecords(outcome)).toMatchObject({ ok: false });
    delete savedFiles[uri];
    expect(await removeExportedRecords(outcome)).toMatchObject({ ok: false });
    expect(store.getBills()).toHaveLength(4);
  });

  test('no records in range', async () => {
    await seed();
    const outcome = await exportSalesToExcel('2026-10-01', '2026-10-31');
    expect(outcome).toMatchObject({ ok: false, code: 'NO_RECORDS' });
    expect(mockNative.saveDocument).not.toHaveBeenCalled();
  });
});
