import { randomUUID } from "node:crypto";
import { mkdir,writeFile } from "node:fs/promises";
import request from "supertest";
import { afterAll,beforeAll,describe,expect,it,vi } from "vitest";
import { app } from "../src/app.js";
import { pool } from "../src/db.js";
import { signEvent } from "../src/reservations.js";

const api=request(app);
const root="/api/v1";
const password=process.env.DEMO_PASSWORD??"TripSphere-Demo-2026!";
const tag=randomUUID();
const start=new Date(Date.now()+35*86400000).toISOString().slice(0,10);
const end=new Date(Date.now()+37*86400000).toISOString().slice(0,10);
const later=new Date(Date.now()+39*86400000).toISOString().slice(0,10);
const report:Record<string,unknown>={run:tag,start,end};
let property:number, plan:number, room:number;
let traveler:string, other:string, manager:string, support:string, admin:string;
const bearer=(token:string)=>"Bearer "+token;
const itinerary={title:"Explore the city on foot",day:start};
const hold=(token:string,key:string,data:Record<string,unknown>={})=>api.post(root+"/holds")
  .set("Authorization",bearer(token)).set("Idempotency-Key",key)
  .send({start,end,planId:plan,guests:2,guestName:"Synthetic Test Guest",companionNames:["Synthetic Companion"],...data});
const booking=(id:string,token:string)=>api.get(root+"/bookings/"+id).set("Authorization",bearer(token));
const action=(id:string,token:string,verb:string,body:Record<string,unknown>={})=>api.post(root+"/bookings/"+id+"/"+verb)
  .set("Authorization",bearer(token)).send(body);
function signed(event:object,valid=true){
  const payload=JSON.stringify(event);
  return api.post(root+"/webhooks/payment").set("Content-Type","application/json")
    .set("x-payment-signature",valid?signEvent(Buffer.from(payload)):"0".repeat(64)).send(payload);
}
async function login(loginName:string){
  const response=await api.post(root+"/auth/login").send({email:loginName+"@tripsphere.test",password});
  expect(response.status).toBe(200);
  return response.body.accessToken as string;
}

beforeAll(async()=>{
  const accounts=await Promise.all(["traveler","traveler2","manager","support","admin"].map(login));
  [traveler,other,manager,support,admin]=accounts;
  const {rows:[created]}=await pool.query(`INSERT INTO properties(destination_id,name,description)
    SELECT min(id),$1,'Synthetic isolated inventory fixture' FROM destinations RETURNING id`,["Capstone "+tag]);
  property=created.id;
  const {rows:[type]}=await pool.query("INSERT INTO room_types(property_id,name,capacity,base_cents) VALUES($1,'One room only',2,10000) RETURNING id",[property]);
  const {rows:[unit]}=await pool.query("INSERT INTO rooms(room_type_id,label) VALUES($1,'101') RETURNING id",[type.id]);
  room=unit.id;
  const {rows:[rate]}=await pool.query("INSERT INTO rate_plans(room_type_id,name,discount_percent,cancellation_percent) VALUES($1,'Flexible',0,0) RETURNING id",[type.id]);
  plan=rate.id;
});

afterAll(async()=>{
  await mkdir(new URL("../../evidence/capstone/",import.meta.url),{recursive:true});
  await writeFile(new URL("../../evidence/capstone/booking-race.json",import.meta.url),JSON.stringify(report,null,2)+"\n");
  if(room){
    await pool.query("DELETE FROM payment_events WHERE payment_id IN (SELECT p.id FROM payments p JOIN reservations b ON b.id=p.reservation_id WHERE room_id=$1)",[room]);
    await pool.query("DELETE FROM refunds WHERE payment_id IN (SELECT p.id FROM payments p JOIN reservations b ON b.id=p.reservation_id WHERE room_id=$1)",[room]);
    await pool.query("DELETE FROM payments WHERE reservation_id IN (SELECT id FROM reservations WHERE room_id=$1)",[room]);
    await pool.query("DELETE FROM cancellations WHERE reservation_id IN (SELECT id FROM reservations WHERE room_id=$1)",[room]);
    await pool.query("DELETE FROM audit_logs WHERE reservation_id IN (SELECT id FROM reservations WHERE room_id=$1)",[room]);
    await pool.query("DELETE FROM notifications WHERE EXISTS(SELECT 1 FROM reservations b WHERE b.room_id=$1 AND notifications.message LIKE '%'||b.id::text||'%')",[room]);
    await pool.query("DELETE FROM reservations WHERE room_id=$1",[room]);
    await pool.query("DELETE FROM rate_plans WHERE id=$1",[plan]);
    await pool.query("DELETE FROM rooms WHERE id=$1",[room]);
    await pool.query("DELETE FROM room_types WHERE property_id=$1",[property]);
    await pool.query("DELETE FROM properties WHERE id=$1",[property]);
  }
  await pool.end();
});

describe("PostgreSQL reservation capstone",()=>{
  it("serializes overlapping holds, permits adjacent dates, and restores inventory",async()=>{
    const keys=[randomUUID(),randomUUID()];
    const tokens=[traveler,other];
    const results=await Promise.all(tokens.map((token,i)=>hold(token,keys[i])));
    expect(results.map(result=>result.status).sort()).toEqual([201,409]);
    const winner=results.findIndex(result=>result.status===201);
    const id=results[winner].body.id;
    const owner=tokens[winner];
    const outsider=tokens[1-winner];
    report.race=results.map(result=>({status:result.status,body:result.body}));
    const duplicate=await hold(owner,keys[winner]);
    expect(duplicate.body.id).toBe(id);
    expect((await hold(owner,keys[winner],{guestName:"Changed Name"})).status).toBe(409);
    expect((await hold(outsider,randomUUID(),{start:end,end:later})).status).toBe(201);
    expect((await hold(outsider,randomUUID(),{end:start})).status).toBe(422);
    expect((await booking(id,outsider)).status).toBe(404);
    expect((await booking(id,manager)).status).toBe(404);
    expect((await booking(id,support)).status).toBe(200);
    expect((await booking(id,admin)).status).toBe(200);
    expect((await action(id,outsider,"cancel")).status).toBe(404);
    expect((await action(id,manager,"cancel")).status).toBe(403);
    const uri=`${root}/properties/${property}/availability?start=${start}&end=${end}`;
    const before=await api.get(uri);
    expect(before.body[0].available).toBe(0);
    const calendar=await api.get(`${root}/properties/${property}/calendar?start=${start}&days=1`);
    expect(calendar.body).toEqual([expect.objectContaining({night:start,available:0})]);
    const paid=await action(id,owner,"payment",{mode:"duplicate"});
    expect(paid.status).toBe(200);
    expect(paid.body.state).toBe("CONFIRMED");
    expect(paid.body.guest_names).toEqual(["Synthetic Test Guest","Synthetic Companion"]);
    const events=await pool.query("SELECT count(*)::int AS count FROM payment_events WHERE payment_id=(SELECT id FROM payments WHERE reservation_id=$1)",[id]);
    expect(events.rows[0].count).toBe(1);
    const nativeFetch=globalThis.fetch;
    const unavailable=vi.spyOn(globalThis,"fetch").mockImplementation((input,init)=>
      String(input).endsWith("/v1/refund")?Promise.reject(new Error("Simulated pricing outage")):nativeFetch(input,init));
    try {
      expect((await action(id,owner,"cancel")).status).toBe(503);
      expect((await booking(id,owner)).body.state).toBe("CONFIRMED");
      expect((await api.get(uri)).body[0].available).toBe(0);
    } finally { unavailable.mockRestore(); }
    expect((await action(id,owner,"cancel")).body.state).toBe("REFUNDED");
    expect((await action(id,owner,"cancel")).body.state).toBe("REFUNDED");
    const refunds=await pool.query("SELECT count(*)::int AS count FROM refunds WHERE payment_id=(SELECT id FROM payments WHERE reservation_id=$1)",[id]);
    expect(refunds.rows[0].count).toBe(1);
    const after=await api.get(uri);
    expect(after.body[0].available).toBe(1);
    report.confirmation={state:paid.body.state,eventCount:events.rows[0].count,refundCount:refunds.rows[0].count,
      inventoryBefore:before.body,inventoryAfter:after.body,cancellationRollback:"confirmed room retained during refund-service outage"};
  },20000);

  it("expires holds, rejects mismatched and unsigned callbacks, and handles payment failures",async()=>{
    const first=await hold(traveler,randomUUID());
    expect(first.status).toBe(201);
    await pool.query("UPDATE reservations SET expires_at=now()-interval '1 second' WHERE id=$1",[first.body.id]);
    const second=await hold(other,randomUUID());
    expect(second.status).toBe(201);
    expect((await booking(first.body.id,traveler)).body.state).toBe("EXPIRED");
    expect((await action(second.body.id,other,"payment",{mode:"timeout"})).status).toBe(504);
    expect((await action(second.body.id,other,"payment",{mode:"failed_callback"})).status).toBe(502);
    const {rows:[payment]}=await pool.query("SELECT * FROM payments WHERE reservation_id=$1",[second.body.id]);
    const event={id:randomUUID(),paymentId:payment.id,status:"paid",amount:payment.amount_cents+1};
    expect((await signed(event,false)).status).toBe(401);
    expect((await signed(event)).status).toBe(409);
    const failed=await action(second.body.id,other,"payment",{mode:"decline"});
    expect(failed.body.state).toBe("PAYMENT_FAILED");
    expect((await action(second.body.id,other,"cancel")).status).toBe(409);
    const {rows:[state]}=await pool.query("SELECT count(*)::int AS confirmed FROM reservations WHERE room_id=$1 AND state='CONFIRMED'",[room]);
    expect(state.confirmed).toBe(0);
    report.failure={expiredState:"EXPIRED",declinedState:failed.body.state,confirmed:state.confirmed};
  },20000);

  it("enforces the PostgreSQL overlap constraint even for direct writes",async()=>{
    const original=await hold(traveler,randomUUID());
    expect(original.status).toBe(201);
    await expect(pool.query(`INSERT INTO reservations(user_id,room_id,plan_id,stay,state,expires_at,amount_cents,
      cancellation_percent,guest_name,guests,request_key,request_hash)
      SELECT user_id,room_id,plan_id,stay,state,expires_at,amount_cents,cancellation_percent,guest_name,guests,$2,'test'
      FROM reservations WHERE id=$1`,[original.body.id,randomUUID()])).rejects.toMatchObject({code:"23P01"});
    report.databaseConstraint="23P01";
    expect((await action(original.body.id,traveler,"cancel")).status).toBe(200);
  });
});

describe("Application contracts",()=>{
  it("validates search and serves live API documentation",async()=>{
    expect((await api.get(root+"/properties?guests=100")).status).toBe(422);
    expect((await api.get(root+"/destinations")).body.length).toBeGreaterThanOrEqual(8);
    expect((await api.get(root+"/properties?limit=1")).body).toHaveLength(1);
    expect((await api.get(root+"/openapi.json")).body.paths["/holds"].post.summary).toContain("inventory hold");
    expect((await api.get(root+"/docs/")).status).toBe(200);
    expect((await api.get(root+"/admin/jobs")).status).toBe(401);
  });

  it("scopes itinerary operations and restricts administrator operations",async()=>{
    const item=await api.post(root+"/itinerary").set("Authorization",bearer(traveler)).send(itinerary);
    expect(item.status).toBe(201);
    expect((await api.get(root+"/itinerary").set("Authorization",bearer(other))).body.some((entry:{id:string})=>entry.id===item.body.id)).toBe(false);
    const itemUrl=root+"/itinerary/"+item.body.id;
    expect((await api.patch(itemUrl).set("Authorization",bearer(other)).send(itinerary)).status).toBe(404);
    const update=await api.patch(itemUrl).set("Authorization",bearer(traveler)).send({...itinerary,title:"Museum visit"});
    expect(update.body.title).toBe("Museum visit");
    expect((await api.delete(itemUrl).set("Authorization",bearer(other))).status).toBe(404);
    expect((await api.delete(itemUrl).set("Authorization",bearer(traveler))).status).toBe(200);
    for(const token of [other,manager,support]){
      expect((await api.get(root+"/admin/users").set("Authorization",bearer(token))).status).toBe(403);
    }
    expect((await api.get(root+"/admin/users").set("Authorization",bearer(admin))).status).toBe(200);
  });

  it("rotates refresh tokens and revokes the previous access token",async()=>{
    const agent=request.agent(app);
    const response=await agent.post(root+"/auth/login").send({email:"traveler@tripsphere.test",password});
    const oldToken=response.body.accessToken;
    const renewed=await agent.post(root+"/auth/refresh");
    expect(renewed.status).toBe(200);
    expect((await agent.get(root+"/profile").set("Authorization",bearer(oldToken))).status).toBe(401);
    expect((await agent.post(root+"/auth/logout")).status).toBe(200);
    expect((await agent.get(root+"/profile").set("Authorization",bearer(renewed.body.accessToken))).status).toBe(401);
  });

  it("reconciles local supplier responses and recovers from provider failures",async()=>{
    const {rows:[type]}=await pool.query("SELECT room_type_id FROM rate_plans WHERE id=$1",[plan]);
    const reconcile=(mode:string,token=admin)=>api.post(root+"/manage/reconciliation").set("Authorization",bearer(token))
      .send({roomType:type.room_type_id,mode});
    expect((await reconcile("normal",manager)).status).toBe(404);
    const stale=await reconcile("stale");
    const outage=await reconcile("outage");
    const timeout=await reconcile("timeout");
    const recovered=await reconcile("normal");
    expect(stale.body.state).toBe("STALE");
    expect(outage.status).toBe(503);
    expect(timeout.body.attempt).toBe(3);
    expect(recovered.body.state).toBe("MATCH");
    report.provider={stale:stale.body,outage:outage.body,timeout:timeout.body,recovered:recovered.body};
  });

  it("records an administrator incident and an auditable recovery",async()=>{
    const url=root+"/admin/incidents";
    const body={kind:"double-booking",severity:"high",description:"Synthetic two-traveler overlap simulation"};
    expect((await api.post(url).set("Authorization",bearer(support)).send(body)).status).toBe(403);
    const opened=await api.post(url).set("Authorization",bearer(admin)).send(body);
    expect(opened.status).toBe(201);
    const id=opened.body.id;
    try {
      const resolved=await api.patch(url+"/"+id).set("Authorization",bearer(admin)).send({
        rootCause:"Two requests targeted identical dates and physical inventory.",
        resolution:"The room type lock and exclusion constraint rejected the overlap.",
        verification:"The PostgreSQL capstone returned one 201 and one 409.",
      });
      expect(resolved.status).toBe(200);
      expect(resolved.body.state).toBe("RECOVERED");
      const audit=await pool.query("SELECT action FROM audit_logs WHERE action LIKE $1 ORDER BY id",["%"+id]);
      expect(audit.rows.map(row=>row.action.split(" ")[0])).toEqual(["INCIDENT_OPEN","INCIDENT_RECOVERED"]);
      report.incidentWorkflow={initial:opened.body.state,final:resolved.body.state,audit:audit.rows};
    } finally {
      await pool.query("DELETE FROM audit_logs WHERE action LIKE $1",["%"+id]);
      await pool.query("DELETE FROM incidents WHERE id=$1",[id]);
    }
  });
});
