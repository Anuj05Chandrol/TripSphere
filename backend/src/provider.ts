import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import { member } from "./auth.js";
import { HttpError,pool,transaction } from "./db.js";
import type { route } from "./app.js";

const modes=["normal","stale","timeout","outage"] as const;
type Mode=typeof modes[number];
type Snapshot={observedAt:number;rooms:number;nightlyCents:number};
type Catalog={capacity:number;nightlyCents:number};
interface InventoryProvider {
  fetch(catalog:Catalog,mode:Mode,signal:AbortSignal):Promise<Snapshot>;
}

const localProvider:InventoryProvider={
  async fetch(catalog,mode,signal) {
    await delay(mode==="timeout"?500:5,null,{signal});
    if (mode==="outage") throw new Error("Mock supplier unavailable");
    return {observedAt:Date.now()-(mode==="stale"?3600000:0),rooms:catalog.capacity,nightlyCents:catalog.nightlyCents};
  },
};

async function fetchInventory(catalog:Catalog,mode:Mode) {
  for (let attempt=1;attempt<=3;attempt++) {
    try {
      const snapshot=await localProvider.fetch(catalog,mode,AbortSignal.timeout(100));
      return {snapshot,attempt};
    } catch {
      if (attempt===3) return {snapshot:null,attempt};
      await delay(attempt*25);
    }
  }
  throw new Error("Unreachable retry state");
}

export function provider(register:typeof route){
  const schema=z.object({roomType:z.number().int().positive(),mode:z.enum(modes)});
  register("post","/manage/reconciliation","Run a local supplier inventory and rate reconciliation",async(req,res)=>{
    const user=await member(req,["manager","admin"]);
    const value=schema.parse(req.body);
    const {rows:[current]}=await pool.query(`SELECT count(r.id) FILTER(WHERE r.active)::int capacity,t.base_cents "nightlyCents"
      FROM room_types t JOIN properties p ON p.id=t.property_id LEFT JOIN rooms r ON r.room_type_id=t.id
      WHERE t.id=$1 AND ($2='admin' OR p.manager_id=$3) GROUP BY t.id`,[value.roomType,user.role,user.id]);
    if (!current) throw new HttpError(404,"Room type not found");
    const {snapshot,attempt}=await fetchInventory(current,value.mode);
    const state=!snapshot?"UNAVAILABLE":Date.now()-snapshot.observedAt>300000?"STALE":
      snapshot.rooms!==current.capacity||snapshot.nightlyCents!==current.nightlyCents?"MISMATCH":"MATCH";
    await transaction(async db=>{
      await db.query("INSERT INTO audit_logs(actor_id,action) VALUES($1,$2)",[user.id,`SUPPLIER_RECONCILIATION ${value.roomType} ${state} ${attempt}`]);
    });
    res.status(state==="UNAVAILABLE"?503:200).json({state,attempt,authoritative:current,provider:snapshot,
      ...(state==="UNAVAILABLE"?{error:"Mock inventory provider unavailable"}:{})});
  },{auth:true,body:schema});
}
