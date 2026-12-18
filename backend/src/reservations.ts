import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import type { PoolClient } from "pg";
import { z } from "zod";
import { digest, type User } from "./auth.js";
import { audit, expire, HttpError, pool, transaction } from "./db.js";

export const staySchema = z.object({ start: z.iso.date(), end: z.iso.date() }).refine(({start,end}) => {
  const nights = (Date.parse(end) - Date.parse(start)) / 86400000;
  return nights > 0 && nights <= 30 && start >= new Date().toISOString().slice(0,10);
}, "Select a future stay of 1 to 30 nights");
export const holdSchema = staySchema.safeExtend({
  planId: z.number().int().positive(), guests: z.number().int().min(1).max(12),
  guestName: z.string().trim().min(2).max(100), promo: z.string().max(30).optional(),
  companionNames: z.array(z.string().trim().min(2).max(100)).max(11).optional(),
}).refine(data=>!data.companionNames||data.companionNames.length<data.guests,"Too many guest names for this booking");

const pricingOrigin = process.env.PRICING_ORIGIN ?? "http://127.0.0.1:8100";
export async function pricing(path: string, init?: RequestInit) {
  try {
    return await fetch(pricingOrigin + path, { ...init, signal: AbortSignal.timeout(4000) });
  } catch { throw new HttpError(503, "Travel service unavailable. Try again shortly."); }
}
const cents = (value: number) => {
  const digits=String(value).padStart(3,"0");
  return digits.slice(0,-2)+"."+digits.slice(-2);
};

export async function hold(user: User, data: z.infer<typeof holdSchema>, key: string) {
  const hash = digest(JSON.stringify(data));
  return transaction(async db => {
    await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [user.id + "|" + key]);
    const { rows: [previous] } = await db.query("SELECT * FROM reservations WHERE user_id=$1 AND request_key=$2", [user.id,key]);
    if (previous) {
      if (previous.request_hash !== hash) throw new HttpError(409, "Idempotency key already used for another request");
      return previous;
    }
    const {rows: [plan]} = await db.query(`SELECT p.*, t.capacity,t.base_cents FROM rate_plans p
      JOIN room_types t ON t.id=p.room_type_id WHERE p.id=$1 FOR UPDATE OF t`, [data.planId]);
    if (!plan) throw new HttpError(404, "Rate plan unavailable");
    await expire(db, plan.room_type_id);
    const { rows: [room] } = await db.query(`SELECT r.id FROM rooms r WHERE r.room_type_id=$1 AND r.active
      AND NOT EXISTS (SELECT 1 FROM reservations b WHERE b.room_id=r.id AND b.stay && daterange($2,$3,'[)')
      AND b.state IN ('HOLD','PENDING_PAYMENT','CONFIRMED')) ORDER BY r.id LIMIT 1`, [plan.room_type_id,data.start,data.end]);
    if (!room) throw new HttpError(409, "No rooms available for those dates");
    const { rows: seasonal } = await db.query(`SELECT ($2::date+i)::text AS stay_day,s.nightly_cents
      FROM seasonal_rates s CROSS JOIN generate_series(0,$3::date-$2::date-1) i
      WHERE s.room_type_id=$1 AND s.dates @> ($2::date+i)`, [plan.room_type_id,data.start,data.end]);
    const quote = await pricing("/v1/quote", {method:"POST",headers:{"content-type":"application/json"},
      body:JSON.stringify({start:data.start,end:data.end,base:cents(plan.base_cents),capacity:plan.capacity,
        guests:data.guests,discount:(plan.discount_percent/100).toFixed(2),promo:data.promo,
        seasonal:Object.fromEntries(seasonal.map(row => [row.stay_day,cents(row.nightly_cents)]))})});
    if (quote.status === 422) throw new HttpError(422, "Guest count or promotion is invalid for this rate");
    if (!quote.ok) throw new HttpError(503, "Pricing is currently unavailable");
    const {total_cents} = z.object({total_cents:z.number().int().nonnegative()}).parse(await quote.json());
    const {rows:[reservation]} = await db.query(`INSERT INTO reservations
      (user_id,room_id,plan_id,stay,state,expires_at,amount_cents,cancellation_percent,guest_name,guests,request_key,request_hash)
      VALUES($1,$2,$3,daterange($4,$5,'[)'),'HOLD',clock_timestamp()+interval '10 minutes',$6,$7,$8,$9,$10,$11)
      RETURNING *`, [user.id,room.id,data.planId,data.start,data.end,total_cents,plan.cancellation_percent,data.guestName,data.guests,key,hash]);
    await db.query(`INSERT INTO reservation_guests(reservation_id,guest_number,name)
      SELECT $1,ordinality::int,name FROM unnest($2::text[]) WITH ORDINALITY AS guest(name,ordinality)`,
      [reservation.id,[data.guestName,...(data.companionNames??[])]]);
    await audit(db,reservation.id,"HOLD",user.id);
    return reservation;
  });
}

const bookingView = `SELECT b.id,b.user_id,b.state,b.amount_cents,b.guest_name,b.guests,b.expires_at,
  lower(b.stay)::text AS start, upper(b.stay)::text AS end,
  h.name AS property,t.name AS room,p.status AS payment_status,f.amount_cents AS refund_cents,
  ARRAY(SELECT g.name FROM reservation_guests g WHERE g.reservation_id=b.id ORDER BY g.guest_number) AS guest_names
  FROM reservations b JOIN rooms r ON r.id=b.room_id JOIN room_types t ON t.id=r.room_type_id
  JOIN properties h ON h.id=t.property_id LEFT JOIN payments p ON p.reservation_id=b.id
  LEFT JOIN refunds f ON f.payment_id=p.id`;
const scope = `($2 IN ('admin','support') OR b.user_id=$1 OR ($2='manager' AND h.manager_id=$1))`;
export async function bookings(user: User, id?: string, offset = 0) {
  const {rows} = await pool.query(bookingView + ` WHERE ${scope}
    AND ($3::uuid IS NULL OR b.id=$3) ORDER BY b.expires_at DESC,b.id LIMIT 50 OFFSET $4`, [user.id,user.role,id ?? null,offset]);
  if (id && !rows.length) throw new HttpError(404,"Booking not found");
  return id ? rows[0] : rows;
}

async function lockBooking(db: PoolClient, id: string, user: User, support: boolean) {
  const { rows: [booking] } = await db.query(`SELECT b.*,b.expires_at>clock_timestamp() AS unexpired
    FROM reservations b WHERE b.id=$1 AND (b.user_id=$2 OR $3) FOR UPDATE`,
    [id,user.id,support && ["support","admin"].includes(user.role)]);
  if (!booking) throw new HttpError(404,"Booking not found");
  return booking;
}

const webhookKey = process.env.WEBHOOK_SECRET ?? randomBytes(32).toString("hex");
export const signEvent = (payload: Buffer) => createHmac("sha256",webhookKey).update(payload).digest("hex");
const eventSchema = z.object({ id:z.uuid(), paymentId:z.uuid(), status:z.enum(["paid","declined"]), amount:z.number().int().nonnegative() });
export async function webhook(payload: Buffer, signature: string) {
  const expected = Buffer.from(signEvent(payload),"hex");
  const received = Buffer.from(signature,"hex");
  if (!/^[a-f\d]{64}$/i.test(signature) || !timingSafeEqual(expected,received)) throw new HttpError(401,"Invalid payment signature");
  let body;
  try { body = JSON.parse(payload.toString()); } catch { throw new HttpError(400, "Malformed payment event"); }
  const event = eventSchema.parse(body);
  return transaction(async db => {
    const {rows:[payment]} = await db.query("SELECT * FROM payments WHERE id=$1", [event.paymentId]);
    if (!payment) throw new HttpError(404,"Payment not found");
    const {rows:[booking]} = await db.query("SELECT *,expires_at>clock_timestamp() unexpired FROM reservations WHERE id=$1 FOR UPDATE",[payment.reservation_id]);
    if (event.amount !== payment.amount_cents) throw new HttpError(409,"Payment amount mismatch");
    const result = await db.query("INSERT INTO payment_events(id,payment_id) VALUES($1,$2) ON CONFLICT DO NOTHING",[event.id,event.paymentId]);
    if (!result.rowCount || booking.state !== "PENDING_PAYMENT" || !booking.unexpired) return { applied:false };
    const state = event.status === "paid" ? "CONFIRMED" : "PAYMENT_FAILED";
    await db.query("UPDATE payments SET status=$2 WHERE id=$1",[event.paymentId,event.status]);
    await db.query("UPDATE reservations SET state=$2 WHERE id=$1",[booking.id,state]);
    await db.query("INSERT INTO notifications(user_id,message) VALUES($1,$2)",[booking.user_id,`Reservation ${booking.id} is ${state.toLowerCase().replace("_"," ")}.`]);
    await audit(db,booking.id,state);
    return {applied:true};
  });
}

export const paymentModes = ["success","decline","pending","timeout","duplicate","failed_callback"] as const;
export async function pay(user: User, id: string, mode: typeof paymentModes[number]) {
  const payment = await transaction(async db => {
    const booking = await lockBooking(db,id,user,false);
    if (!booking.unexpired || !["HOLD","PENDING_PAYMENT"].includes(booking.state)) throw new HttpError(409,"Booking can no longer be paid");
    await db.query("UPDATE reservations SET state='PENDING_PAYMENT' WHERE id=$1",[id]);
    if (booking.state === "HOLD") await audit(db,id,"PENDING_PAYMENT",user.id);
    const {rows:[payment]} = await db.query(`INSERT INTO payments(reservation_id,amount_cents,status)
      VALUES($1,$2,'pending') ON CONFLICT(reservation_id) DO UPDATE SET reservation_id=excluded.reservation_id RETURNING *`,[id,booking.amount_cents]);
    return payment;
  });
  if (mode === "timeout") throw new HttpError(504,"Sandbox timed out. Retry before the hold expires.");
  if (mode === "pending") return bookings(user,id);
  const payload = Buffer.from(JSON.stringify({id:randomUUID(),paymentId:payment.id,
    amount:payment.amount_cents,status:mode === "decline" ? "declined" : "paid"}));
  if (mode === "failed_callback") throw new HttpError(502, "Sandbox callback delivery failed. You can retry.");
  const signature = signEvent(payload);
  await webhook(payload,signature);
  if (mode === "duplicate") await webhook(payload,signature);
  return bookings(user,id);
}

export async function cancel(user: User, id: string) {
  return transaction(async db => {
    const booking = await lockBooking(db,id,user,true);
    if (["CANCELLED","REFUNDED"].includes(booking.state)) return {id,state:booking.state};
    if (!["CONFIRMED","HOLD","PENDING_PAYMENT"].includes(booking.state)
        || (booking.state !== "CONFIRMED" && !booking.unexpired)) throw new HttpError(409,"Booking cannot be cancelled");
    let state = "CANCELLED";
    if (booking.state === "CONFIRMED") {
      const response = await pricing("/v1/refund", { method:"POST", headers:{"content-type":"application/json"},
        body:JSON.stringify({total:cents(booking.amount_cents),fee:(booking.cancellation_percent/100).toFixed(2)}) });
      if (!response.ok) throw new HttpError(503,"Refund calculation unavailable");
      const { refund } = z.object({refund:z.string().regex(/^\d+\.\d{2}$/)}).parse(await response.json());
      const amount = Number(refund.replace(".",""));
      if (amount > 0) {
        const result = await db.query(`INSERT INTO refunds(payment_id,amount_cents)
          SELECT id,$2 FROM payments WHERE reservation_id=$1 AND status='paid'`,[id,amount]);
        if (!result.rowCount) throw new HttpError(409,"No settled payment found");
        await db.query("UPDATE payments SET status='refunded' WHERE reservation_id=$1",[id]);
        state = "REFUNDED";
      }
    }
    await db.query("UPDATE payments SET status='expired' WHERE reservation_id=$1 AND status='pending'", [id]);
    await db.query("INSERT INTO cancellations(reservation_id,actor_id) VALUES($1,$2)",[id,user.id]);
    await db.query("UPDATE reservations SET state=$2 WHERE id=$1",[id,state]);
    await db.query("INSERT INTO notifications(user_id,message) VALUES($1,$2)",[booking.user_id,`Reservation ${id} was cancelled.`]);
    await audit(db,id,state,user.id);
    return {id,state};
  });
}
