/**
 * Billing data store.
 *
 * Bills are saved PERMANENTLY in an SQLite database in the app's private storage
 * on the phone (see android/.../BillsDatabase.kt). They survive the app being
 * closed or killed and phone restarts. They are removed only when the user:
 *   - deletes a bill (with confirmation), or
 *   - chooses "Yes, Remove Records" after a successful Excel export.
 * (Uninstalling the app or "Clear storage" in Android settings also deletes them.)
 *
 * Every change is written to the database FIRST. The in-app list is updated only
 * after the database confirms the write, so the screen never shows a bill that
 * is not really saved.
 *
 * A copy of the bills is kept in memory for fast searching and totals.
 */
import { useSyncExternalStore } from 'react';
import { pad2, roundMoney, toDateKey } from '../utils/format';

export interface BillItem {
  id: string;
  name: string;
  quantity: number;
  rate: number;
  total: number;
}

export interface Bill {
  id: string;
  billNo: string;
  /** epoch milliseconds */
  createdAt: number;
  /** local YYYY-MM-DD, derived from createdAt */
  dateKey: string;
  items: BillItem[];
  totalAmount: number;
  /** epoch ms of the last successful Excel export that included this bill */
  exportedAt?: number;
}

export interface NewItemInput {
  name: string;
  quantity: number;
  rate: number;
}

export interface SequenceState {
  /** yyMMdd of the day the sequence belongs to */
  day: string;
  seq: number;
}

/** Permanent storage used by the store (native SQLite in the app, a fake in tests). */
export interface BillDatabase {
  loadAll(): Promise<Bill[]>;
  insert(bill: Bill): Promise<void>;
  deleteMany(ids: string[]): Promise<number>;
  markExported(ids: string[], at: number): Promise<number>;
}

export interface DaySummary {
  dateKey: string;
  billCount: number;
  totalSales: number;
  itemCount: number;
  bills: Bill[];
}

type Listener = () => void;

let bills: Bill[] = []; // newest first
let sequence: SequenceState = { day: '', seq: 0 };
let database: BillDatabase | null = null;
let saveSequence: ((s: SequenceState) => void) | null = null;
let loaded = false;
const listeners = new Set<Listener>();
let idCounter = 0;

export class BillValidationError extends Error {}
/** Thrown when the phone has no space left to save. */
export class StorageFullError extends Error {}
export class DatabaseError extends Error {}

function uid(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter.toString(
    36,
  )}_${Math.random().toString(36).slice(2, 8)}`;
}

function emit() {
  bills = bills.slice(); // new identity so subscribers re-render
  listeners.forEach(l => l());
}

function dayCode(d: Date): string {
  return `${String(d.getFullYear()).slice(-2)}${pad2(d.getMonth() + 1)}${pad2(
    d.getDate(),
  )}`;
}

function formatBillNo(day: string, seq: number): string {
  return `KC-${day}-${seq < 1000 ? `00${seq}`.slice(-3) : seq}`;
}

function parseBillNo(billNo: string): SequenceState | null {
  const m = /^KC-(\d{6})-(\d+)$/.exec(billNo);
  return m ? { day: m[1], seq: parseInt(m[2], 10) } : null;
}

function wrapDbError(e: any): Error {
  const code = String(e?.code ?? '');
  const msg = String(e?.message ?? e);
  if (
    code === 'ENOSPC' ||
    /ENOSPC|no space|SQLITE_FULL|disk is full/i.test(msg)
  ) {
    return new StorageFullError(
      'The phone storage is full. The bill could not be saved.',
    );
  }
  return new DatabaseError(`Could not save to phone storage: ${msg}`);
}

function requireDb(): BillDatabase {
  if (!database) {
    throw new DatabaseError('Bill storage is not ready yet.');
  }
  return database;
}

export function lineTotal(quantity: number, rate: number): number {
  return roundMoney(quantity * rate);
}

export function sumMoney(values: number[]): number {
  return roundMoney(values.reduce((a, b) => a + b, 0));
}

// ---------------------------------------------------------------- setup

/**
 * Opens the store on top of a database and loads every saved bill.
 * `restoredSequence` is the last used bill-number sequence (kept separately so
 * numbers never repeat even after exported bills were removed).
 */
export async function openStore(
  db: BillDatabase,
  options: {
    restoredSequence?: SequenceState | null;
    onSequenceChange?: (s: SequenceState) => void;
  } = {},
): Promise<number> {
  database = db;
  saveSequence = options.onSequenceChange ?? null;
  const all = await db.loadAll();
  bills = [...all].sort((a, b) => b.createdAt - a.createdAt);

  let seq: SequenceState = { day: '', seq: 0 };
  const r = options.restoredSequence;
  if (r && typeof r.day === 'string' && Number.isFinite(r.seq)) {
    seq = { day: r.day, seq: r.seq };
  }
  // Never go below the highest bill number already stored.
  for (const b of bills) {
    const p = parseBillNo(b.billNo);
    if (p && (p.day > seq.day || (p.day === seq.day && p.seq > seq.seq))) {
      seq = p;
    }
  }
  sequence = seq;
  loaded = true;
  emit();
  return bills.length;
}

export function isLoaded(): boolean {
  return loaded;
}

export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// ---------------------------------------------------------------- queries

export function getBills(): Bill[] {
  return bills;
}

export function getBill(id: string): Bill | undefined {
  return bills.find(b => b.id === id);
}

/** Bill number that the next saved bill will receive (display only). */
export function peekNextBillNo(now: Date = new Date()): string {
  const day = dayCode(now);
  const seq = sequence.day === day ? sequence.seq + 1 : 1;
  return formatBillNo(day, seq);
}

/** Bills whose local date is within [fromKey, toKey] inclusive (keys are YYYY-MM-DD). */
export function getBillsInRange(
  fromKey: string,
  toKey: string,
  source: Bill[] = bills,
): Bill[] {
  const lo = fromKey <= toKey ? fromKey : toKey;
  const hi = fromKey <= toKey ? toKey : fromKey;
  return source
    .filter(b => b.dateKey >= lo && b.dateKey <= hi)
    .sort((a, b) => a.createdAt - b.createdAt);
}

export function getDaySummary(
  dateKey: string,
  source: Bill[] = bills,
): DaySummary {
  const dayBills = source.filter(b => b.dateKey === dateKey);
  return {
    dateKey,
    billCount: dayBills.length,
    totalSales: sumMoney(dayBills.map(b => b.totalAmount)),
    itemCount: dayBills.reduce((n, b) => n + b.items.length, 0),
    bills: dayBills,
  };
}

/** Search by (partial, case-insensitive) bill number / item name and/or exact date. */
export function searchBills(
  query: { text?: string; dateKey?: string | null },
  source: Bill[] = bills,
): Bill[] {
  const raw = (query.text ?? '').trim().toUpperCase();
  const text = raw.replace(/\s+/g, '');
  return source.filter(b => {
    if (query.dateKey && b.dateKey !== query.dateKey) {
      return false;
    }
    if (text) {
      const billNo = b.billNo.toUpperCase();
      const compact = billNo.replace(/-/g, '');
      const byNo =
        billNo.includes(text) || compact.includes(text.replace(/-/g, ''));
      const byItem = b.items.some(i => i.name.toUpperCase().includes(raw));
      if (!byNo && !byItem) {
        return false;
      }
    }
    return true;
  });
}

export function countUnexported(source: Bill[] = bills): number {
  return source.filter(b => !b.exportedAt).length;
}

export function getEarliestDateKey(
  source: Bill[] = bills,
  onlyUnexported = false,
): string | null {
  let min: string | null = null;
  for (const b of source) {
    if (onlyUnexported && b.exportedAt) {
      continue;
    }
    if (min === null || b.dateKey < min) {
      min = b.dateKey;
    }
  }
  return min;
}

export function getEarliestUnexportedDateKey(
  source: Bill[] = bills,
): string | null {
  return getEarliestDateKey(source, true);
}

/** Last `days` days (oldest first) with their totals, for the dashboard chart. */
export function getRecentDays(
  days: number,
  now: Date = new Date(),
  source: Bill[] = bills,
): DaySummary[] {
  const out: DaySummary[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    out.push(getDaySummary(toDateKey(d), source));
  }
  return out;
}

// ---------------------------------------------------------------- mutations

export function validateItem(input: NewItemInput): string | null {
  if (!input.name || !input.name.trim()) {
    return 'Enter the item name.';
  }
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) {
    return 'Quantity must be greater than zero.';
  }
  if (!Number.isFinite(input.rate) || input.rate < 0) {
    return 'Rate must be zero or more.';
  }
  if (input.quantity > 100000 || input.rate > 10000000) {
    return 'Quantity or rate is too large.';
  }
  return null;
}

export function makeItem(input: NewItemInput): BillItem {
  const error = validateItem(input);
  if (error) {
    throw new BillValidationError(error);
  }
  return {
    id: uid('item'),
    name: input.name.trim(),
    quantity: input.quantity,
    rate: roundMoney(input.rate),
    total: lineTotal(input.quantity, input.rate),
  };
}

/**
 * Saves a bill permanently. Bill number and date/time are generated here.
 * Resolves only after the bill is written to phone storage.
 * Throws StorageFullError if the phone is full (nothing is saved).
 */
export async function addBill(
  items: BillItem[],
  now: Date = new Date(),
): Promise<Bill> {
  const db = requireDb();
  if (!items.length) {
    throw new BillValidationError('Add at least one item to the bill.');
  }
  items.forEach(i => {
    const error = validateItem(i);
    if (error) {
      throw new BillValidationError(error);
    }
  });
  const day = dayCode(now);
  const seq = sequence.day === day ? sequence.seq + 1 : 1;

  const cleanItems = items.map(i => ({
    ...i,
    rate: roundMoney(i.rate),
    total: lineTotal(i.quantity, i.rate),
  }));
  const bill: Bill = {
    id: uid('bill'),
    billNo: formatBillNo(day, seq),
    createdAt: now.getTime(),
    dateKey: toDateKey(now),
    items: cleanItems,
    totalAmount: sumMoney(cleanItems.map(i => i.total)),
  };

  try {
    await db.insert(bill);
  } catch (e) {
    throw wrapDbError(e);
  }
  sequence = { day, seq };
  saveSequence?.(sequence);
  bills = [bill, ...bills];
  emit();
  return bill;
}

/** Deletes one bill permanently. Caller must ask the user to confirm first. */
export async function deleteBill(id: string): Promise<boolean> {
  const db = requireDb();
  if (!bills.some(b => b.id === id)) {
    return false;
  }
  try {
    await db.deleteMany([id]);
  } catch (e) {
    throw wrapDbError(e);
  }
  bills = bills.filter(b => b.id !== id);
  emit();
  return true;
}

export async function markExported(
  ids: string[],
  at: number = Date.now(),
): Promise<number> {
  const db = requireDb();
  const set = new Set(ids);
  const targets = bills.filter(b => set.has(b.id)).map(b => b.id);
  if (!targets.length) {
    return 0;
  }
  try {
    await db.markExported(targets, at);
  } catch (e) {
    throw wrapDbError(e);
  }
  bills = bills.map(b => (set.has(b.id) ? { ...b, exportedAt: at } : b));
  emit();
  return targets.length;
}

/**
 * Permanently removes exactly the given bills, and only if each one also falls
 * inside [fromKey, toKey]. Bills outside the range are never touched.
 */
export async function removeBillsInRange(
  ids: string[],
  fromKey: string,
  toKey: string,
): Promise<number> {
  const db = requireDb();
  const lo = fromKey <= toKey ? fromKey : toKey;
  const hi = fromKey <= toKey ? toKey : fromKey;
  const set = new Set(ids);
  const targets = bills
    .filter(b => set.has(b.id) && b.dateKey >= lo && b.dateKey <= hi)
    .map(b => b.id);
  if (!targets.length) {
    return 0;
  }
  try {
    await db.deleteMany(targets);
  } catch (e) {
    throw wrapDbError(e);
  }
  const removed = new Set(targets);
  bills = bills.filter(b => !removed.has(b.id));
  emit();
  return targets.length;
}

/** Test helper: forget the in-memory copy. Never called by the app UI. */
export function __resetForTests() {
  bills = [];
  sequence = { day: '', seq: 0 };
  database = null;
  saveSequence = null;
  loaded = false;
  listeners.clear();
}

// ---------------------------------------------------------------- React hooks

export function useBills(): Bill[] {
  return useSyncExternalStore(subscribe, getBills, getBills);
}

export function useDaySummary(dateKey: string): DaySummary {
  const all = useBills();
  return getDaySummary(dateKey, all);
}
