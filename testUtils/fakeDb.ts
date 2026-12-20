/**
 * In-memory stand-in for the phone's SQLite database, used by tests.
 * Data is deep-copied in and out, like a real disk, so it survives a
 * simulated app restart (store reset + reopen).
 */
import type { Bill, BillDatabase } from '../src/data/salesStore';

export class FakeDisk implements BillDatabase {
  rows = new Map<string, string>();
  failNext: null | 'ENOSPC' | 'IO' = null;
  calls: string[] = [];

  private maybeFail(op: string) {
    this.calls.push(op);
    if (this.failNext) {
      const kind = this.failNext;
      this.failNext = null;
      throw Object.assign(
        new Error(
          kind === 'ENOSPC'
            ? 'database or disk is full (code 13 SQLITE_FULL)'
            : 'disk I/O error',
        ),
        { code: kind === 'ENOSPC' ? 'ENOSPC' : 'DB_FAILED' },
      );
    }
  }

  async loadAll(): Promise<Bill[]> {
    return [...this.rows.values()].map(r => JSON.parse(r));
  }
  async insert(bill: Bill): Promise<void> {
    this.maybeFail('insert');
    if (this.rows.has(bill.id)) {
      throw new Error('UNIQUE constraint failed');
    }
    this.rows.set(bill.id, JSON.stringify(bill));
  }
  async deleteMany(ids: string[]): Promise<number> {
    this.maybeFail('delete');
    let n = 0;
    ids.forEach(id => {
      if (this.rows.delete(id)) {
        n++;
      }
    });
    return n;
  }
  async markExported(ids: string[], at: number): Promise<number> {
    this.maybeFail('mark');
    let n = 0;
    ids.forEach(id => {
      const r = this.rows.get(id);
      if (r) {
        this.rows.set(id, JSON.stringify({ ...JSON.parse(r), exportedAt: at }));
        n++;
      }
    });
    return n;
  }
}
