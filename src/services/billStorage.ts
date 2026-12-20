/**
 * Opens the permanent bill database at app start.
 *
 * Bills are stored in SQLite on the phone (native module). The bill-number
 * sequence is also kept in SharedPreferences, so bill numbers never repeat even
 * after exported bills have been removed from the database.
 */
import Native from '../native/NativeKandha';
import {
  Bill,
  BillDatabase,
  SequenceState,
  openStore,
} from '../data/salesStore';

const SEQ_KEY = 'bill_sequence';

export const nativeBillDatabase: BillDatabase = {
  async loadAll(): Promise<Bill[]> {
    const json = await Native.dbLoadBills();
    const rows = JSON.parse(json) as any[];
    return rows.map(r => ({
      id: String(r.id),
      billNo: String(r.billNo),
      createdAt: Number(r.createdAt),
      dateKey: String(r.dateKey),
      totalAmount: Number(r.totalAmount),
      exportedAt: r.exportedAt != null ? Number(r.exportedAt) : undefined,
      items: (r.items ?? []).map((i: any) => ({
        id: String(i.id),
        name: String(i.name),
        quantity: Number(i.quantity),
        rate: Number(i.rate),
        total: Number(i.total),
      })),
    }));
  },
  async insert(bill: Bill): Promise<void> {
    await Native.dbInsertBill(JSON.stringify(bill));
  },
  async deleteMany(ids: string[]): Promise<number> {
    return Native.dbDeleteBills(JSON.stringify(ids));
  },
  async markExported(ids: string[], at: number): Promise<number> {
    return Native.dbMarkExported(JSON.stringify(ids), at);
  },
};

/** Loads all saved bills. Returns how many bills were loaded. */
export async function openBillStorage(
  db: BillDatabase = nativeBillDatabase,
): Promise<number> {
  let restored: SequenceState | null = null;
  try {
    const raw = await Native.getPreference(SEQ_KEY);
    if (raw) {
      restored = JSON.parse(raw);
    }
  } catch {
    // numbering continues from the highest stored bill number
  }
  return openStore(db, {
    restoredSequence: restored,
    onSequenceChange: s => {
      Native.setPreference(SEQ_KEY, JSON.stringify(s)).catch(() => {});
    },
  });
}
