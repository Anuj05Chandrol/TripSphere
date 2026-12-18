import { Queue, Worker } from "bullmq";
import pino from "pino";
import { expire, pool, transaction } from "./db.js";
const logger=pino({base:undefined});
const url=new URL(process.env.REDIS_URL ?? "redis://127.0.0.1:56379");
const connection={host:url.hostname,port:Number(url.port||6379),password:url.password||undefined,maxRetriesPerRequest:null};
const name="tripsphere-operations";
const queue=new Queue(name,{connection:{...connection,maxRetriesPerRequest:1}});
const worker=new Worker(name,async () => transaction(async db=>{
  const changed=await expire(db);
  await db.query("INSERT INTO background_jobs(name,changed) VALUES('expire-holds',$1)",[changed]);
  return changed;
}),{connection});
worker.on("error",err=>logger.error({message:err.message},"Worker error"));
worker.on("failed",(job,err)=>logger.error({id:job?.id,message:err.message},"Job failed"));
queue.on("error",err=>logger.error({message:err.message},"Queue error"));
let scheduling=false;
async function ensureSchedule() {
  if (scheduling) return;
  scheduling=true;
  try {
    if (!await queue.getJobScheduler("hold-expiry")) {
      await queue.upsertJobScheduler("hold-expiry",{every:30000},{name:"expire-holds",
        opts:{attempts:5,backoff:{type:"exponential",delay:2000},removeOnComplete:100,removeOnFail:100}});
    }
  } catch (err) {
    logger.error({message:(err as Error).message},"Unable to register expiry schedule");
  } finally { scheduling=false; }
}
const scheduleTimer=setInterval(()=>{void ensureSchedule();},15000);
await ensureSchedule();
for (const signal of ["SIGINT","SIGTERM"]) process.once(signal,async ()=>{
  clearInterval(scheduleTimer);
  await worker.close(); await queue.close(); await pool.end();
});
