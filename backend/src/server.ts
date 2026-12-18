import { app, logger } from "./app.js";
import { pool } from "./db.js";

const server = app.listen(Number(process.env.API_PORT ?? 4100),process.env.API_HOST ?? "127.0.0.1",()=>logger.info("TripSphere API listening"));
for (const signal of ["SIGINT","SIGTERM"]) {
  process.once(signal,()=>server.close(()=>{void pool.end();}));
}
