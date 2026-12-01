// Internal production component; deliberately not wired to any HTTP route or provider.
// Adapter contract: atomic(fn), query(sql,...bindings) -> rows.
export class Q4QuotaLedger {
  constructor(db) {
    this.db = db;
    db.query('CREATE TABLE IF NOT EXISTS q4_budget(month TEXT PRIMARY KEY, remaining INTEGER NOT NULL, observed_ms INTEGER NOT NULL)');
    db.query('CREATE TABLE IF NOT EXISTS q4_attempt(game TEXT PRIMARY KEY, month TEXT NOT NULL, reserved_ms INTEGER NOT NULL, status TEXT NOT NULL)');
  }
  // Called ONLY by a trusted, authenticated provider-quota adapter; never by viewers.
  reconcile({month, remaining, observedMs, nowMs, verified}) {
    if (verified !== true || !Number.isSafeInteger(nowMs) || !Number.isSafeInteger(observedMs) || observedMs > nowMs || nowMs-observedMs > 60000 || month !== new Date(nowMs).toISOString().slice(0,7) || !Number.isSafeInteger(remaining) || remaining < 0 || remaining > 500) return false;
    return this.db.atomic(() => {
      const old=this.db.query('SELECT remaining,observed_ms FROM q4_budget WHERE month=?',month)[0];
      if (old && observedMs <= old.observed_ms) return false;
      // Never raise the balance mid-month; unresolved reservations remain charged.
      const next=old ? Math.min(old.remaining,remaining) : remaining;
      this.db.query('INSERT INTO q4_budget VALUES(?,?,?) ON CONFLICT(month) DO UPDATE SET remaining=excluded.remaining,observed_ms=excluded.observed_ms',month,next,observedMs);
      return true;
    });
  }
  reserve({gameId,nowMs,observedMs,enabled,qualified,openingBoundary,firstSnap}) {
    // All flags are supplied by the independent trusted scanner, not by a client.
    if(enabled!==true) return 'DISABLED';
    if(typeof gameId!=='string'||!gameId.trim()||gameId.length>128||!Number.isSafeInteger(nowMs)||!Number.isSafeInteger(observedMs)||observedMs>nowMs||nowMs-observedMs>15000||qualified!==true||openingBoundary!==true||firstSnap!==false) return 'WINDOW_OR_QUALIFICATION_UNVERIFIED';
    const month=new Date(nowMs).toISOString().slice(0,7);
    return this.db.atomic(() => {
      if(this.db.query('SELECT game FROM q4_attempt WHERE game=?',gameId).length) return 'ALREADY_RESERVED';
      const budget=this.db.query('SELECT remaining FROM q4_budget WHERE month=?',month)[0];
      if(!budget) return 'QUOTA_UNVERIFIED';
      if(budget.remaining<102) return 'QUOTA_RESERVED';
      this.db.query('INSERT INTO q4_attempt VALUES(?,?,?,?)',gameId,month,nowMs,'RESERVED');
      this.db.query('UPDATE q4_budget SET remaining=remaining-2 WHERE month=?',month);
      return 'RESERVED'; // Persisted before any external call. No retry or refund.
    });
  }
  finish(gameId,status) {
    if(!['CAPTURED','UNAVAILABLE','FAILED','WINDOW_CLOSED'].includes(status)) return false;
    return this.db.atomic(() => {
      const row=this.db.query('SELECT status FROM q4_attempt WHERE game=?',gameId)[0];
      if(!row||row.status!=='RESERVED') return false;
      this.db.query('UPDATE q4_attempt SET status=? WHERE game=?',status,gameId);return true;
    });
  }
}
// Cloudflare Durable Object adapter; caller must own a private single instance.
export const durableSqlAdapter = storage => ({atomic: fn => storage.transactionSync(fn), query: (sql,...args) => Array.from(storage.sql.exec(sql,...args))});
