import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import jwt from "jsonwebtoken";
import type { Request } from "express";
import { HttpError, pool, transaction } from "./db.js";

export const roles = ["traveler", "manager", "support", "admin"] as const;
export type User = { id: string; email: string; name: string; role: typeof roles[number] };
const jwtKey = process.env.JWT_SECRET ?? randomBytes(32).toString("hex");

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + scryptSync(password, salt, 64).toString("hex");
}

export function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  return timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(hash, "hex"));
}

export const digest = (value: string) => createHash("sha256").update(value).digest("hex");

export async function issueSession(user: User, existing?: string) {
  const token = randomBytes(32).toString("base64url");
  const session = digest(token);
  await transaction(async db => {
    if (existing) {
      const result = await db.query("DELETE FROM sessions WHERE token_hash=$1 AND user_id=$2 AND expires_at>now()", [digest(existing), user.id]);
      if (!result.rowCount) throw new HttpError(401, "Session expired");
    }
    await db.query("INSERT INTO sessions VALUES($1,$2,now()+interval '7 days')", [session, user.id]);
  });
  return { user, accessToken: jwt.sign({ sid: session }, jwtKey, { subject: user.id, expiresIn: "15m", algorithm: "HS256" }), refreshToken: token };
}

export async function member(req: Request, allowed = roles as readonly User["role"][]) {
  const header = req.get("authorization") ?? "";
  if (!header.startsWith("Bearer ")) throw new HttpError(401, "Sign in to continue");
  let claims;
  try { claims = jwt.verify(header.slice(7), jwtKey, { algorithms: ["HS256"] }); }
  catch { throw new HttpError(401, "Session expired"); }
  if (typeof claims === "string" || !claims.sub || !claims.sid) throw new HttpError(401, "Session expired");
  const { rows: [user] } = await pool.query<User>(`SELECT u.id,u.email,u.name,u.role FROM users u
    JOIN sessions s ON s.user_id=u.id WHERE u.id=$1 AND s.token_hash=$2 AND s.expires_at>now()`, [claims.sub, claims.sid]);
  if (!user) throw new HttpError(401, "Session expired");
  if (!allowed.includes(user.role)) throw new HttpError(403, "Permission denied");
  return user;
}
