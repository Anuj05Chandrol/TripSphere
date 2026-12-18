import { randomUUID } from "node:crypto";
import express, { type RequestHandler } from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import pino from "pino";
import swagger from "swagger-ui-express";
import { z } from "zod";
import { digest, hashPassword, issueSession, member, roles, verifyPassword, type User } from "./auth.js";
import { HttpError, pool } from "./db.js";
import { bookings, cancel, hold, holdSchema, pay, paymentModes, pricing, staySchema, webhook } from "./reservations.js";
import { operations } from "./operations.js";
import { passwords } from "./password-reset.js";
import { incidents } from "./incidents.js";
import { provider } from "./provider.js";

export const app = express();
export const logger = pino({base:undefined});
const paths: Record<string,Record<string,object>> = {};
const spec = { openapi:"3.1.0", info:{title:"TripSphere API",version:"1.0.0"},
  servers:[{url:"/api/v1"}], components:{securitySchemes:{bearer:{type:"http",scheme:"bearer"}}}, paths };
let requests = 0;
app.disable("x-powered-by");
app.use(helmet());
app.use((req,res,next) => {
  const requestId = randomUUID();
  const start = performance.now();
  requests++;
  res.set("x-request-id",requestId);
  res.on("finish",()=>logger.info({requestId,method:req.method,status:res.statusCode,durationMs:Math.round(performance.now()-start)}));
  next();
});
app.get("/health",(_req,res)=>res.json({status:"ok"}));
app.get("/ready",async (_req,res)=>{
  await pool.query("SELECT 1");
  const upstream = await pricing("/ready");
  if (!upstream.ok) throw new HttpError(503,"Pricing is not ready");
  res.json({status:"ready"});
});
app.get("/metrics",(_req,res)=>res.type("text/plain").send(`# TYPE tripsphere_requests_total counter\ntripsphere_requests_total ${requests}\n`));
app.use("/api/v1/auth",rateLimit({windowMs:60000,limit:40,standardHeaders:"draft-8",legacyHeaders:false,
  handler:(_req,res)=>{res.status(429).json({error:"Too many authentication requests",requestId:res.get("x-request-id")});}}));
app.post("/api/v1/webhooks/payment",express.raw({type:"application/json",limit:"32kb"}),async (req,res)=>{
  if (!Buffer.isBuffer(req.body)) throw new HttpError(415,"Expected JSON payload");
  res.json(await webhook(req.body,req.get("x-payment-signature") ?? ""));
});
paths["/webhooks/payment"] = {post:{summary:"Verify and apply a signed sandbox event", responses:{"200":{description:"Event acknowledged"},"401":{description:"Invalid signature"}}}};
app.use(express.json({limit:"32kb"}));
app.get("/api/v1/openapi.json",(_req,res)=>res.json(spec));
app.use("/api/v1/docs",swagger.serve,swagger.setup(spec));
export function route(method:"get"|"post"|"patch"|"delete",path:string,summary:string,handler:RequestHandler,options: {
  auth?:boolean; body?:z.ZodType; query?:z.ZodType; status?:number; idempotency?:boolean;
} = {}) {
  app[method]("/api/v1"+path,handler);
  const template = path.replace(/:(\w+)/g,"{$1}");
  const parameters: object[] = [...path.matchAll(/:(\w+)/g)].map(([,name]) => ({name,in:"path",required:true,schema:{type:"string"}}));
  if (options.query) {
    const schema = z.toJSONSchema(options.query,{io:"input",unrepresentable:"any"}) as {properties?:Record<string,object>;required?:string[]};
    for (const [name,property] of Object.entries(schema.properties ?? {})) {
      parameters.push({name,in:"query",required:schema.required?.includes(name) ?? false,schema:property});
    }
  }
  if (options.idempotency) parameters.push({name:"Idempotency-Key",in:"header",required:true,schema:{type:"string",minLength:8,maxLength:100}});
  (paths[template] ??= {})[method] = { summary, parameters, security:options.auth?[{bearer:[]}]:[],
    ...(options.body ? {requestBody:{required:true,content:{"application/json":{schema:z.toJSONSchema(options.body,{io:"input",unrepresentable:"any"})}}}} : {}),
    responses:{[options.status ?? 200]:{description:"Success"},default:{description:"JSON error with requestId"}} };
}

const account = z.object({email:z.email().max(254).transform(v=>v.toLowerCase()),password:z.string().min(10).max(128)});
const signup = account.extend({name:z.string().trim().min(2).max(100)});
const refresh = z.object({refreshToken:z.string().regex(/^[\w-]{43}$/)});
const cookie = "ts_refresh";
function getRefresh(req: express.Request) {
  const cookieValue = req.get("cookie")?.split(";").map(value=>value.trim()).find(value=>value.startsWith(cookie+"="))?.slice(cookie.length+1);
  return refresh.parse({refreshToken: cookieValue ?? req.body?.refreshToken}).refreshToken;
}
function sessionResponse(res:express.Response,session:Awaited<ReturnType<typeof issueSession>>,status=200) {
  res.cookie(cookie,session.refreshToken,{httpOnly:true,sameSite:"strict",secure:process.env.SECURE_COOKIES==="true",path:"/api/v1/auth",maxAge:604800000});
  res.status(status).json({user:session.user,accessToken:session.accessToken});
}
route("post","/auth/register","Register a traveler",async (req,res)=>{
  const data = signup.parse(req.body);
  const {rows:[user]} = await pool.query<User>("INSERT INTO users(email,name,password_hash) VALUES($1,$2,$3) RETURNING id,email,name,role",
    [data.email,data.name,hashPassword(data.password)]);
  sessionResponse(res,await issueSession(user),201);
},{body:signup,status:201});
const invalidPassword = hashPassword("invalid-credential-placeholder");
route("post","/auth/login","Start a session",async (req,res)=>{
  const {email,password} = account.parse(req.body);
  const {rows:[record]} = await pool.query<User & {password_hash:string}>("SELECT * FROM users WHERE email=$1",[email]);
  if (!verifyPassword(password,record?.password_hash ?? invalidPassword) || !record) throw new HttpError(401,"Email or password is incorrect");
  const {password_hash:stored,...user} = record;
  void stored;
  sessionResponse(res,await issueSession(user));
},{body:account});
route("post","/auth/refresh","Rotate refresh session",async (req,res)=>{
  const token=getRefresh(req);
  const {rows:[user]} = await pool.query<User>(`SELECT u.id,u.email,u.name,u.role FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=$1 AND s.expires_at>now()`,[digest(token)]);
  if (!user) throw new HttpError(401,"Session expired");
  sessionResponse(res,await issueSession(user,token));
});
route("post","/auth/logout","Revoke refresh session",async (req,res)=>{
  await pool.query("DELETE FROM sessions WHERE token_hash=$1",[digest(getRefresh(req))]);
  res.clearCookie(cookie,{path:"/api/v1/auth"}).json({ok:true});
});
route("get","/profile","Read current user",async (req,res)=>{res.json(await member(req));},{auth:true});
route("get","/system","Check dependencies from the administration workspace",async (req,res)=>{
  await member(req,["admin"]);
  await pool.query("SELECT 1");
  const response=await pricing("/ready");
  if (!response.ok) throw new HttpError(503,"Search service unavailable");
  res.json({status:"ready"});
},{auth:true});
const profile = z.object({name:z.string().trim().min(2).max(100)});
route("patch","/profile","Update profile",async (req,res)=>{
  const user=await member(req);
  const {name}=profile.parse(req.body);
  await pool.query("UPDATE users SET name=$1 WHERE id=$2",[name,user.id]);
  res.json({...user,name});
},{auth:true,body:profile});

const search = z.object({q:z.string().max(100).optional(),sort:z.enum(["recommended","price","rating"]).optional(),
  limit:z.coerce.number().int().min(1).max(50).optional(),offset:z.coerce.number().int().min(0).optional(),
  guests:z.coerce.number().int().min(1).max(12).optional(),max_price:z.coerce.number().int().min(1).optional(),
  amenity:z.string().max(80).optional(),start:z.iso.date().optional(),end:z.iso.date().optional()});
route("get","/destinations","List destinations and synthetic coordinates",async (_req,res)=>{
  const response=await pricing("/v1/destinations");
  res.status(response.status).json(await response.json());
});
route("get","/properties","Search and rank accommodations",async (req,res)=>{
  const qs = new URLSearchParams();
  for (const [name,value] of Object.entries(search.parse(req.query))) if (value!==undefined) qs.set(name,String(value));
  const response=await pricing("/v1/properties?"+qs);
  res.status(response.status).json(await response.json());
},{query:search});
const numericId=z.coerce.number().int().positive();
route("get","/properties/:id","View property and rate plans",async (req,res)=>{
  const id=numericId.parse(req.params.id);
  const {rows:[property]}=await pool.query(`SELECT p.id,p.name,p.description,p.rating,p.amenities,d.name destination,d.country
    FROM properties p JOIN destinations d ON d.id=p.destination_id WHERE p.id=$1`,[id]);
  if (!property) throw new HttpError(404,"Property not found");
  const {rows:rooms}=await pool.query(`SELECT t.*,coalesce(json_agg(p ORDER BY p.id) FILTER (WHERE p.id IS NOT NULL),'[]') plans
    FROM room_types t LEFT JOIN rate_plans p ON p.room_type_id=t.id WHERE t.property_id=$1 GROUP BY t.id ORDER BY t.id`,[id]);
  res.json({...property,rooms});
});
route("get","/properties/:id/availability","Show available room counts per type for a stay",async (req,res)=>{
  const {start,end}=staySchema.parse(req.query);
  const {rows}=await pool.query(`SELECT t.id,t.name,count(r.id)::int available
    FROM room_types t LEFT JOIN rooms r ON r.room_type_id=t.id AND r.active
    AND NOT EXISTS(SELECT 1 FROM reservations b WHERE b.room_id=r.id AND b.stay && daterange($2,$3,'[)')
      AND (b.state='CONFIRMED' OR (b.state IN ('HOLD','PENDING_PAYMENT') AND b.expires_at>now())))
    WHERE t.property_id=$1 GROUP BY t.id ORDER BY t.id`,[numericId.parse(req.params.id),start,end]);
  res.json(rows);
},{query:staySchema});
const calendar=z.object({start:z.iso.date(),days:z.coerce.number().int().min(1).max(31).default(14)});
route("get","/properties/:id/calendar","Show night-by-night physical inventory",async (req,res)=>{
  const {start,days}=calendar.parse(req.query);
  const property=numericId.parse(req.params.id);
  const {rows}=await pool.query(`WITH dates AS (
    SELECT $2::date+i AS night FROM generate_series(0,$3::int-1) i
  )
  SELECT dates.night::text AS night,t.id AS room_type_id,t.name,count(r.id)::int AS available
  FROM dates CROSS JOIN room_types t LEFT JOIN rooms r ON r.room_type_id=t.id AND r.active
  AND NOT EXISTS (SELECT 1 FROM reservations b WHERE b.room_id=r.id AND b.stay @> dates.night
    AND (b.state='CONFIRMED' OR (b.state IN ('HOLD','PENDING_PAYMENT') AND b.expires_at>now())))
  WHERE t.property_id=$1 GROUP BY dates.night,t.id ORDER BY dates.night,t.id`,[property,start,days]);
  res.json(rows);
},{query:calendar});
route("post","/holds","Create a ten-minute inventory hold",async (req,res)=>{
  const user=await member(req,["traveler"]);
  const key=z.string().trim().min(8).max(100).parse(req.get("idempotency-key"));
  const result=await hold(user,holdSchema.parse(req.body),key);
  res.status(201).json({id:result.id,state:result.state,expires_at:result.expires_at,amount_cents:result.amount_cents});
},{auth:true,body:holdSchema,status:201,idempotency:true});
const pageQuery=z.object({offset:z.coerce.number().int().min(0).default(0)});
route("get","/bookings","List authorized bookings (50 per page)",async (req,res)=>{
  res.json(await bookings(await member(req),undefined,pageQuery.parse(req.query).offset));
},{auth:true,query:pageQuery});
route("get","/bookings/:id","Look up an authorized booking",async (req,res)=>{
  res.json(await bookings(await member(req),z.uuid().parse(req.params.id)));
},{auth:true});
const paymentSchema=z.object({mode:z.enum(paymentModes)});
route("post","/bookings/:id/payment","Submit a payment to the local sandbox",async (req,res)=>{
  res.json(await pay(await member(req,["traveler"]),z.uuid().parse(req.params.id),paymentSchema.parse(req.body).mode));
},{auth:true,body:paymentSchema});
route("post","/bookings/:id/cancel","Cancel a booking and settle any refund",async (req,res)=>{
  res.json(await cancel(await member(req,["traveler","support","admin"]),z.uuid().parse(req.params.id)));
},{auth:true});
route("get","/bookings/:id/audit","Read events for an authorized booking",async (req,res)=>{
  const id=z.uuid().parse(req.params.id);
  await bookings(await member(req),id);
  res.json((await pool.query("SELECT action,created_at FROM audit_logs WHERE reservation_id=$1 ORDER BY id",[id])).rows);
},{auth:true});
route("get","/notifications","Read local booking notifications",async (req,res)=>{
  res.json((await pool.query("SELECT id,message,created_at FROM notifications WHERE user_id=$1 ORDER BY id DESC LIMIT 50",[(await member(req)).id])).rows);
},{auth:true});
const itinerary=z.object({title:z.string().trim().min(1).max(120),day:z.iso.date()});
route("get","/itinerary","List itinerary entries",async (req,res)=>{
  res.json((await pool.query("SELECT id,title,day::text FROM itineraries WHERE user_id=$1 ORDER BY day,id",[(await member(req)).id])).rows);
},{auth:true});
route("post","/itinerary","Add an itinerary entry",async (req,res)=>{
  const {title,day}=itinerary.parse(req.body);
  res.status(201).json((await pool.query("INSERT INTO itineraries(user_id,title,day) VALUES($1,$2,$3) RETURNING id,title,day::text",[(await member(req)).id,title,day])).rows[0]);
},{auth:true,body:itinerary,status:201});
route("patch","/itinerary/:id","Update an owned itinerary entry",async (req,res)=>{
  const user=await member(req);
  const id=z.uuid().parse(req.params.id);
  const {title,day}=itinerary.parse(req.body);
  const {rows:[entry]}=await pool.query(`UPDATE itineraries SET title=$3,day=$4 WHERE id=$1 AND user_id=$2
    RETURNING id,title,day::text`,[id,user.id,title,day]);
  if (!entry) throw new HttpError(404,"Itinerary entry not found");
  res.json(entry);
},{auth:true,body:itinerary});
route("delete","/itinerary/:id","Delete an owned itinerary entry",async (req,res)=>{
  const user=await member(req);
  const id=z.uuid().parse(req.params.id);
  const deleted=await pool.query("DELETE FROM itineraries WHERE id=$1 AND user_id=$2",[id,user.id]);
  if (!deleted.rowCount) throw new HttpError(404,"Itinerary entry not found");
  res.json({id});
},{auth:true});
operations(route);
passwords(route);
incidents(route);
provider(route);
app.use((_req,res)=>{res.status(404).json({error:"Route not found",requestId:res.get("x-request-id")});});
app.use(((error:unknown,_req,res,_next)=>{
  const code=typeof error==="object" && error!==null && "code" in error ? error.code : undefined;
  const badJson=error instanceof SyntaxError && "status" in error;
  const tooLarge=typeof error==="object" && error!==null && "type" in error && error.type==="entity.too.large";
  const status=error instanceof HttpError?error.status:error instanceof z.ZodError?422:badJson?400:tooLarge?413:
    ["23505","23P01"].includes(String(code))?409:500;
  if (status>=500) logger.error({requestId:res.get("x-request-id"),status,code});
  res.status(status).json({error:error instanceof HttpError?error.message:error instanceof z.ZodError?"Check the submitted fields":
    status===409?"The request conflicts with existing data":status===400?"Malformed JSON":status===413?"Request is too large":"Unexpected service error",
    ...(error instanceof z.ZodError?{fields:error.issues.map(issue=>({path:issue.path,message:issue.message}))}:{}),
    requestId:res.get("x-request-id")});
}) as express.ErrorRequestHandler);
