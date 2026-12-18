import { z } from "zod";
import type { route } from "./app.js";
import { member } from "./auth.js";
import { HttpError,pool,transaction } from "./db.js";
export function incidents(register:typeof route) {
  const report=z.object({kind:z.enum(["double-booking","stale-inventory","payment-mismatch","cancellation-failure","provider-outage"]),
    severity:z.enum(["low","medium","high"]),description:z.string().trim().min(8).max(2000)});
  register("get","/admin/incidents","Review recorded incidents",async(req,res)=>{
    await member(req,["admin"]);
    res.json((await pool.query("SELECT * FROM incidents ORDER BY detected_at DESC LIMIT 100")).rows);
  },{auth:true});
  register("post","/admin/incidents","Record detected incident",async(req,res)=>{
    const actor=await member(req,["admin"]);
    const data=report.parse(req.body);
    const incident=await transaction(async db=>{
      const {rows:[row]}=await db.query("INSERT INTO incidents(kind,severity,state,description,actor_id) VALUES($1,$2,'OPEN',$3,$4) RETURNING *",
        [data.kind,data.severity,data.description,actor.id]);
      await db.query("INSERT INTO audit_logs(actor_id,action) VALUES($1,$2)",[actor.id,`INCIDENT_OPEN ${row.id}`]);
      return row;
    });
    res.status(201).json(incident);
  },{auth:true,body:report,status:201});
  const recovery=z.object({rootCause:z.string().trim().min(8).max(2000),resolution:z.string().trim().min(8).max(2000),
    verification:z.string().trim().min(8).max(2000)});
  register("patch","/admin/incidents/:id","Record recovery and verification",async(req,res)=>{
    const actor=await member(req,["admin"]);
    const id=z.uuid().parse(req.params.id);
    const data=recovery.parse(req.body);
    const incident=await transaction(async db=>{
      const {rows:[row]}=await db.query(`UPDATE incidents SET state='RECOVERED',root_cause=$2,resolution=$3,verification=$4
        WHERE id=$1 AND state='OPEN' RETURNING *`,[id,data.rootCause,data.resolution,data.verification]);
      if (!row) throw new HttpError(409,"Open incident not found");
      await db.query("INSERT INTO audit_logs(actor_id,action) VALUES($1,$2)",[actor.id,`INCIDENT_RECOVERED ${id}`]);
      return row;
    });
    res.json(incident);
  },{auth:true,body:recovery});
}
