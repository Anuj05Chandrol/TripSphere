import { randomBytes,randomUUID } from "node:crypto";
import { mkdir,writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import type { route } from "./app.js";
import { digest,hashPassword } from "./auth.js";
import { HttpError,pool,transaction } from "./db.js";

export function passwords(register:typeof route) {
  const email=z.object({email:z.email().max(254).transform(v=>v.toLowerCase())});
  register("post","/auth/forgot","Send a reset link to local mail capture",async (req,res)=>{
    const value=email.parse(req.body);
    const {rows:[user]}=await pool.query("SELECT id FROM users WHERE email=$1",[value.email]);
    if (user) {
      const token=randomBytes(32).toString("base64url");
      const inbox=new URL("../../logs/mail/",import.meta.url);
      await mkdir(inbox,{recursive:true});
      await transaction(async db=>{
        await db.query("SELECT id FROM users WHERE id=$1 FOR UPDATE",[user.id]);
        await db.query("DELETE FROM password_resets WHERE user_id=$1",[user.id]);
        await db.query("INSERT INTO password_resets VALUES($1,$2,now()+interval '20 minutes')",[digest(token),user.id]);
        await writeFile(fileURLToPath(new URL(randomUUID()+".json",inbox)),
          JSON.stringify({to:value.email,subject:"Reset your TripSphere password",url:`/reset#${token}`})+"\n",{flag:"wx"});
      });
    }
    res.json({ok:true});
  },{body:email});
  const reset=z.object({token:z.string().regex(/^[\w-]{43}$/),password:z.string().min(10).max(128)});
  register("post","/auth/reset","Redeem a single-use reset token",async(req,res)=>{
    const {token,password}=reset.parse(req.body);
    await transaction(async db=>{
      const {rows:[reset]}=await db.query("SELECT user_id FROM password_resets WHERE token_hash=$1 AND expires_at>now()",[digest(token)]);
      if (!reset) throw new HttpError(400,"Reset link expired or invalid");
      await db.query("SELECT id FROM users WHERE id=$1 FOR UPDATE",[reset.user_id]);
      const result=await db.query("DELETE FROM password_resets WHERE token_hash=$1 AND expires_at>now()",[digest(token)]);
      if (!result.rowCount) throw new HttpError(400,"Reset link expired or invalid");
      await db.query("UPDATE users SET password_hash=$2 WHERE id=$1",[reset.user_id,hashPassword(password)]);
      await db.query("DELETE FROM sessions WHERE user_id=$1",[reset.user_id]);
    });
    res.json({ok:true});
  },{body:reset});
}
