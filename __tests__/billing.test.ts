/**
 * @jest-environment node
 */
import * as store from '../src/data/salesStore';
import {
  formatINR,
  formatIndianNumber,
  parseAmount,
  toDateKey,
} from '../src/utils/format';
import { FakeDisk } from '../testUtils/fakeDb';

const at = (y: number, m: number, d: number, h = 10, min = 0) =>
  new Date(y, m - 1, d, h, min);
const item = (name: string, quantity: number, rate: number) =>
  store.makeItem({ name, quantity, rate });

let disk: FakeDisk;
beforeEach(async () => {
  store.__resetForTests();
  disk = new FakeDisk();
  await store.openStore(disk);
});

/** Simulates the app process being killed and started again. */
async function restartApp(seq?: store.SequenceState | null) {
  store.__resetForTests();
  await store.openStore(disk, { restoredSequence: seq });
}

describe('billing', () => {
  test('calculates item totals and bill total, auto-generates bill no and date', async () => {
    const now = at(2026, 11, 20, 9, 30);
    expect(store.peekNextBillNo(now)).toBe('KC-261120-001');
    const bill = await store.addBill(
      [item('Necklace set', 2, 149.5), item('Bangle', 3, 99.99)],
      now,
    );
    expect(bill.billNo).toBe('KC-261120-001');
    expect(bill.items.map(i => i.total)).toEqual([299, 299.97]);
    expect(bill.totalAmount).toBe(598.97);
    expect(bill.dateKey).toBe('2026-11-20');
    expect(bill.createdAt).toBe(now.getTime());
    expect((await store.addBill([item('Ring', 1, 10)], now)).billNo).toBe(
      'KC-261120-002',
    );
    expect(
      (await store.addBill([item('Ring', 1, 10)], at(2026, 11, 21))).billNo,
    ).toBe('KC-261121-001');
  });

  test('rejects empty bills and invalid items', async () => {
    await expect(store.addBill([])).rejects.toThrow('at least one item');
    expect(() => item('', 1, 1)).toThrow('item name');
    expect(() => item('X', 0, 1)).toThrow('Quantity');
    expect(() => item('X', 1, -1)).toThrow('Rate');
    expect(store.getBills()).toHaveLength(0);
    expect(disk.rows.size).toBe(0);
  });

  test("today's total sales and number of bills", async () => {
    await store.addBill([item('A', 1, 100)], at(2026, 11, 19));
    await store.addBill([item('B', 2, 50.25)], at(2026, 11, 20, 9));
    await store.addBill([item('C', 1, 10)], at(2026, 11, 20, 18));
    const s = store.getDaySummary('2026-11-20');
    expect(s.billCount).toBe(2);
    expect(s.totalSales).toBe(110.5);
    expect(s.itemCount).toBe(2);
    expect(store.getDaySummary('2026-11-18').billCount).toBe(0);
  });

  test('search by bill number (full, partial, without dashes), item name and date', async () => {
    await store.addBill([item('Chain', 1, 1)], at(2026, 11, 19));
    await store.addBill([item('Bangle', 1, 1)], at(2026, 11, 20));
    await store.addBill([item('Earring', 1, 1)], at(2026, 11, 20));
    expect(
      store.searchBills({ text: 'KC-261120-002' }).map(b => b.billNo),
    ).toEqual(['KC-261120-002']);
    expect(store.searchBills({ text: '261120' })).toHaveLength(2);
    expect(store.searchBills({ text: 'kc261119001' })).toHaveLength(1);
    expect(store.searchBills({ text: 'bang' })).toHaveLength(1);
    expect(store.searchBills({ dateKey: '2026-11-19' })).toHaveLength(1);
    expect(
      store.searchBills({ text: '002', dateKey: '2026-11-19' }),
    ).toHaveLength(0);
  });

  test('delete removes only that bill, from memory and from the database', async () => {
    const a = await store.addBill([item('A', 1, 1)], at(2026, 11, 20));
    const b = await store.addBill([item('B', 1, 2)], at(2026, 11, 20));
    expect(await store.deleteBill(a.id)).toBe(true);
    expect(store.getBills().map(x => x.id)).toEqual([b.id]);
    expect([...disk.rows.keys()]).toEqual([b.id]);
    expect(await store.deleteBill('nope')).toBe(false);
  });

  test('date range filtering is inclusive and order-independent', async () => {
    await store.addBill([item('A', 1, 1)], at(2026, 11, 17, 23, 59));
    await store.addBill([item('B', 1, 1)], at(2026, 11, 18, 0, 0));
    await store.addBill([item('C', 1, 1)], at(2026, 11, 20, 23, 59));
    await store.addBill([item('D', 1, 1)], at(2026, 11, 21, 0, 1));
    expect(
      store
        .getBillsInRange('2026-11-18', '2026-11-20')
        .map(b => b.items[0].name),
    ).toEqual(['B', 'C']);
    expect(store.getBillsInRange('2026-11-20', '2026-11-18')).toHaveLength(2);
  });
});

describe('permanent storage', () => {
  test('bills survive the app being killed and reopened', async () => {
    await store.addBill([item('Chain', 1, 500)], at(2026, 11, 20, 10));
    await store.addBill([item('Ring', 2, 150)], at(2026, 11, 20, 11));
    await restartApp();
    expect(store.getBills()).toHaveLength(2);
    expect(store.getDaySummary('2026-11-20').totalSales).toBe(800);
    // newest first after reload
    expect(store.getBills()[0].items[0].name).toBe('Ring');
  });

  test('bill numbers continue after restart, even if exported bills were removed', async () => {
    const saved: store.SequenceState[] = [];
    store.__resetForTests();
    await store.openStore(disk, { onSequenceChange: s => saved.push(s) });
    const a = await store.addBill([item('A', 1, 1)], at(2026, 11, 20));
    const b = await store.addBill([item('A', 1, 1)], at(2026, 11, 20));
    await store.removeBillsInRange([a.id, b.id], '2026-11-20', '2026-11-20');
    await restartApp(saved[saved.length - 1]);
    expect(store.getBills()).toHaveLength(0);
    expect(
      (await store.addBill([item('A', 1, 1)], at(2026, 11, 20))).billNo,
    ).toBe('KC-261120-003');
  });

  test('without the saved sequence, numbering continues from the highest stored bill', async () => {
    await store.addBill([item('A', 1, 1)], at(2026, 11, 20));
    await store.addBill([item('A', 1, 1)], at(2026, 11, 20));
    await restartApp(null);
    expect(store.peekNextBillNo(at(2026, 11, 20))).toBe('KC-261120-003');
  });

  test('storage full while saving: bill is NOT shown as saved, StorageFullError thrown', async () => {
    disk.failNext = 'ENOSPC';
    await expect(
      store.addBill([item('A', 1, 1)], at(2026, 11, 20)),
    ).rejects.toBeInstanceOf(store.StorageFullError);
    expect(store.getBills()).toHaveLength(0);
    expect(store.peekNextBillNo(at(2026, 11, 20))).toBe('KC-261120-001'); // number not used up
    // next save works once space is available
    expect(
      (await store.addBill([item('A', 1, 1)], at(2026, 11, 20))).billNo,
    ).toBe('KC-261120-001');
  });

  test('database error on delete keeps the bill', async () => {
    const a = await store.addBill([item('A', 1, 1)], at(2026, 11, 20));
    disk.failNext = 'IO';
    await expect(store.deleteBill(a.id)).rejects.toBeInstanceOf(
      store.DatabaseError,
    );
    expect(store.getBill(a.id)).toBeDefined();
    expect(disk.rows.has(a.id)).toBe(true);
  });

  test('exported flag is saved permanently', async () => {
    const a = await store.addBill([item('A', 1, 1)], at(2026, 11, 20));
    await store.markExported([a.id], 12345);
    await restartApp();
    expect(store.getBill(a.id)?.exportedAt).toBe(12345);
    expect(store.countUnexported()).toBe(0);
  });
});

describe('formatting', () => {
  test('Indian rupee formatting', () => {
    expect(formatINR(1234567.5)).toBe('₹12,34,567.50');
    expect(formatINR(999)).toBe('₹999.00');
    expect(formatIndianNumber(100000)).toBe('1,00,000.00');
  });
  test('amount parsing', () => {
    expect(parseAmount('12.5')).toBe(12.5);
    expect(parseAmount(' 3 ')).toBe(3);
    expect(parseAmount('-1')).toBeNull();
    expect(parseAmount('1e3')).toBeNull();
    expect(parseAmount('')).toBeNull();
  });
  test('date keys are local dates', () => {
    expect(toDateKey(at(2026, 1, 5, 0, 1))).toBe('2026-01-05');
  });
});
