import { z } from "zod";
import type { route } from "./app.js";
import { member, roles, type User } from "./auth.js";
import { HttpError, pool, transaction } from "./db.js";
import { pricing } from "./reservations.js";

const staff = ["manager","admin"] as const;
const id = z.coerce.number().int().positive();
const propertyDraft = z.object({name:z.string().trim().min(2).max(120),description:z.string().trim().min(10).max(1000),destinationId:id});
const roomDraft = z.object({name:z.string().trim().min(2).max(100),capacity:z.number().int().min(1).max(12),
  baseCents:z.number().int().min(1).max(10000000),inventory:z.number().int().min(1).max(100)});
const inventory = z.object({active:z.boolean()});
const rate = z.object({name:z.string().trim().min(2).max(100), discount:z.number().int().min(0).max(100),
  fee:z.number().int().min(0).max(100)});
const seasonal = z.object({start:z.iso.date(),end:z.iso.date(),nightlyCents:z.number().int().min(1).max(10000000)})
  .refine(v=>v.end>v.start,"End must follow start");
async function propertyAccess(user:User, propertyId:number) {
  const result = await pool.query("SELECT id FROM properties WHERE id=$1 AND ($2='admin' OR manager_id=$3)",[propertyId,user.role,user.id]);
  if (!result.rowCount) throw new HttpError(404,"Property not found");
}
async function typeAccess(user:User, typeId:number) {
  const result = await pool.query(`SELECT t.id FROM room_types t JOIN properties p ON p.id=t.property_id
    WHERE t.id=$1 AND ($2='admin' OR p.manager_id=$3)`,[typeId,user.role,user.id]);
  if (!result.rowCount) throw new HttpError(404,"Room type not found");
}
export function operations(register:typeof route) {
  register("get","/manage/properties","List assigned properties",async (req,res)=>{
    const user=await member(req,staff);
    res.json((await pool.query(`SELECT p.id,p.name,p.description,p.destination_id,d.name destination
      FROM properties p JOIN destinations d ON d.id=p.destination_id WHERE $1='admin' OR p.manager_id=$2 ORDER BY p.id LIMIT 100`,[user.role,user.id])).rows);
  },{auth:true});
  register("post","/manage/properties","Create a managed property",async (req,res)=>{
    const user=await member(req,staff);
    const v=propertyDraft.parse(req.body);
    res.status(201).json((await pool.query("INSERT INTO properties(name,description,destination_id,manager_id) VALUES($1,$2,$3,$4) RETURNING id",[v.name,v.description,v.destinationId,user.id])).rows[0]);
  },{auth:true,body:propertyDraft,status:201});
  register("patch","/manage/properties/:id","Update property details",async (req,res)=>{
    const user=await member(req,staff);
    const propertyId=id.parse(req.params.id);
    const v=propertyDraft.parse(req.body);
    await propertyAccess(user,propertyId);
    await pool.query("UPDATE properties SET name=$2,description=$3,destination_id=$4 WHERE id=$1",[propertyId,v.name,v.description,v.destinationId]);
    res.json({id:propertyId});
  },{auth:true,body:propertyDraft});
  register("post","/manage/properties/:id/rooms","Create room type and numbered physical inventory",async (req,res)=>{
    const user=await member(req,staff);
    const propertyId=id.parse(req.params.id);
    await propertyAccess(user,propertyId);
    const v=roomDraft.parse(req.body);
    const result=await transaction(async db=>{
      const {rows:[room]}=await db.query("INSERT INTO room_types(property_id,name,capacity,base_cents) VALUES($1,$2,$3,$4) RETURNING id",[propertyId,v.name,v.capacity,v.baseCents]);
      await db.query("INSERT INTO rooms(room_type_id,label) SELECT $1,i::text FROM generate_series(1,$2::int) i",[room.id,v.inventory]);
      return room;
    });
    res.status(201).json(result);
  },{auth:true,body:roomDraft,status:201});
  register("get","/manage/room-types/:id/inventory","Review physical rooms and committed dates",async (req,res)=>{
    const user=await member(req,staff);
    const roomType=id.parse(req.params.id);
    await typeAccess(user,roomType);
    res.json((await pool.query(`SELECT r.id,r.label,r.active,
      coalesce(json_agg(json_build_object('start',lower(b.stay),'end',upper(b.stay),'state',b.state))
      FILTER (WHERE b.id IS NOT NULL),'[]') stays FROM rooms r LEFT JOIN reservations b ON b.room_id=r.id
      AND upper(b.stay)>=CURRENT_DATE AND (b.state='CONFIRMED' OR (b.state IN ('HOLD','PENDING_PAYMENT') AND b.expires_at>now()))
      WHERE r.room_type_id=$1 GROUP BY r.id ORDER BY r.id`,[roomType])).rows);
  },{auth:true});
  register("patch","/manage/inventory/:id","Set physical room availability",async (req,res)=>{
    const user=await member(req,staff);
    const roomId=id.parse(req.params.id);
    const v=inventory.parse(req.body);
    await transaction(async db=>{
      const {rows:[room]}=await db.query(`SELECT r.room_type_id FROM rooms r JOIN room_types t ON t.id=r.room_type_id
        JOIN properties p ON p.id=t.property_id WHERE r.id=$1 AND ($2='admin' OR p.manager_id=$3) FOR UPDATE OF t`,[roomId,user.role,user.id]);
      if (!room) throw new HttpError(404,"Room not found");
      if (!v.active && (await db.query(`SELECT 1 FROM reservations WHERE room_id=$1 AND upper(stay)>CURRENT_DATE
        AND (state='CONFIRMED' OR (state IN ('HOLD','PENDING_PAYMENT') AND expires_at>now())) LIMIT 1`,[roomId])).rowCount) {
        throw new HttpError(409,"Room has an upcoming reservation");
      }
      await db.query("UPDATE rooms SET active=$2 WHERE id=$1",[roomId,v.active]);
    });
    res.json({id:roomId,active:v.active});
  },{auth:true,body:inventory});
  register("post","/manage/room-types/:id/rates","Create a rate plan",async (req,res)=>{
    const roomType=id.parse(req.params.id);
    await typeAccess(await member(req,staff),roomType);
    const v=rate.parse(req.body);
    res.status(201).json((await pool.query("INSERT INTO rate_plans(room_type_id,name,discount_percent,cancellation_percent) VALUES($1,$2,$3,$4) RETURNING id",[roomType,v.name,v.discount,v.fee])).rows[0]);
  },{auth:true,body:rate,status:201});
  register("post","/manage/room-types/:id/seasonal","Create a seasonal rate",async (req,res)=>{
    const roomType=id.parse(req.params.id);
    await typeAccess(await member(req,staff),roomType);
    const v=seasonal.parse(req.body);
    await pool.query("INSERT INTO seasonal_rates VALUES($1,daterange($2,$3,'[)'),$4)",[roomType,v.start,v.end,v.nightlyCents]);
    res.status(201).json({roomType});
  },{auth:true,body:seasonal,status:201});
  register("get","/manage/analytics","Show reservation totals by managed property",async (req,res)=>{
    const user=await member(req,staff);
    res.json((await pool.query(`SELECT p.name,count(b.id)::int confirmed,coalesce(sum(b.amount_cents),0)::text revenue_cents
      FROM properties p LEFT JOIN room_types t ON t.property_id=p.id LEFT JOIN rooms r ON r.room_type_id=t.id
      LEFT JOIN reservations b ON b.room_id=r.id AND b.state='CONFIRMED'
      WHERE $1='admin' OR p.manager_id=$2 GROUP BY p.id ORDER BY p.name LIMIT 100`,[user.role,user.id])).rows);
  },{auth:true});
  register("get","/admin/destination-analytics","Show FastAPI destination analytics",async (req,res)=>{
    await member(req,["admin"]);
    const response=await pricing("/v1/analytics");
    res.status(response.status).json(await response.json());
  },{auth:true});
  register("get","/admin/users","List platform users",async (req,res)=>{
    await member(req,["admin"]);
    res.json((await pool.query("SELECT id,name,email,role FROM users ORDER BY email LIMIT 100")).rows);
  },{auth:true});
  const roleChange=z.object({role:z.enum(roles)});
  register("patch","/admin/users/:id","Change a user's platform role",async (req,res)=>{
    const actor=await member(req,["admin"]);
    const target=z.uuid().parse(req.params.id);
    if (actor.id===target) throw new HttpError(409,"Use another administrator to change your role");
    const {role}=roleChange.parse(req.body);
    await transaction(async db=>{
      const result=await db.query("UPDATE users SET role=$2 WHERE id=$1",[target,role]);
      if (!result.rowCount) throw new HttpError(404,"User not found");
      await db.query("DELETE FROM sessions WHERE user_id=$1",[target]);
      await db.query("INSERT INTO audit_logs(actor_id,action) VALUES($1,$2)",[actor.id,`ROLE_CHANGE ${target} ${role}`]);
    });
    res.json({id:target,role});
  },{auth:true,body:roleChange});
  register("get","/admin/jobs","List recent background job runs",async (req,res)=>{
    await member(req,["admin"]);
    res.json((await pool.query("SELECT * FROM background_jobs ORDER BY id DESC LIMIT 50")).rows);
  },{auth:true});
  register("get","/admin/audit","List recent platform audit records",async (req,res)=>{
    await member(req,["admin"]);
    res.json((await pool.query("SELECT * FROM audit_logs ORDER BY id DESC LIMIT 100")).rows);
  },{auth:true});
}
