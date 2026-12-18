import pg, { type PoolClient } from "pg";

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL ?? "postgresql://tripsphere:tripsphere@127.0.0.1:55432/tripsphere",
  connectionTimeoutMillis: 3000,
  statement_timeout: 8000,
});

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function transaction<T>(operation: (db: PoolClient) => Promise<T>) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const value = await operation(db);
    await db.query("COMMIT");
    return value;
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}

export async function audit(db: PoolClient, id: string, action: string, actor?: string) {
  await db.query("INSERT INTO audit_logs(reservation_id,action,actor_id) VALUES($1,$2,$3)", [id, action, actor]);
}

export async function expire(db: PoolClient, roomType?: number) {
  const { rows } = await db.query<{id: string}>(`UPDATE reservations SET state='EXPIRED'
    WHERE state IN ('HOLD','PENDING_PAYMENT') AND expires_at <= clock_timestamp()
    AND ($1::int IS NULL OR room_id IN (SELECT id FROM rooms WHERE room_type_id=$1))
    RETURNING id`, [roomType ?? null]);
  if (rows.length) {
    await db.query("UPDATE payments SET status='expired' WHERE reservation_id=ANY($1::uuid[]) AND status='pending'", [rows.map(row => row.id)]);
    for (const row of rows) await audit(db, row.id, "EXPIRED");
  }
  return rows.length;
}
