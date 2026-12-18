import { readFile, readdir } from "node:fs/promises";
import { hashPassword } from "./auth.js";
import { pool, transaction } from "./db.js";

const password = process.env.DEMO_PASSWORD ?? "TripSphere-Demo-2026!";
const accounts = [
  ["traveler","Alex Morgan"],["traveler2","Sam Rivera"],["manager","Riley Patel"],
  ["support","Jamie Brooks"],["admin","Cameron Lee"],
];
const catalog = [
  ["Lisbon","Portugal",38.7223,-9.1393,["The Alfama House","Casa da Luz","Miradouro Hotel"]],
  ["Kyoto","Japan",35.0116,135.7681,["The Garden Ryokan","Higashiyama Retreat","The Kamo House"]],
  ["Ubud","Indonesia",-8.5069,115.2625,["The Canopy Retreat","Mana Ridge Villas","Bamboo Courtyard"]],
  ["Copenhagen","Denmark",55.6761,12.5683,["Nordhavn House","The Linden Hotel","Nyhavn Studio"]],
  ["Cape Town","South Africa",-33.9249,18.4241,["Table Bay House","The Mountain Pavilion"]],
  ["Reykjavik","Iceland",64.1466,-21.9426,["Harbour Lights Hotel","Lava House"]],
  ["Marrakesh","Morocco",31.6295,-7.9811,["Riad Saffron","The Juniper House"]],
  ["Vancouver","Canada",49.2827,-123.1207,["Pacific Canopy Lodge","Cedar Quay"]],
] as const;

try {
  const migrationDirectory=new URL("../../database/migrations/",import.meta.url);
  await transaction(async db=>{
    await db.query("SELECT pg_advisory_xact_lock(408181)");
    await db.query("CREATE TABLE IF NOT EXISTS schema_migrations(name text PRIMARY KEY, applied_at timestamptz DEFAULT now())");
    for (const name of (await readdir(migrationDirectory)).filter(name=>name.endsWith(".sql")).sort()) {
      if ((await db.query("SELECT 1 FROM schema_migrations WHERE name=$1",[name])).rowCount) continue;
      await db.query(await readFile(new URL(name,migrationDirectory),"utf8"));
      await db.query("INSERT INTO schema_migrations(name) VALUES($1)",[name]);
    }
    for (const [account,name] of accounts) {
      await db.query("INSERT INTO users(email,name,role,password_hash) VALUES($1,$2,$3,$4) ON CONFLICT(email) DO NOTHING",
        [account+"@tripsphere.test",name,account==="traveler2"?"traveler":account,hashPassword(password)]);
    }
    const {rows:[manager]}=await db.query("SELECT id FROM users WHERE email='manager@tripsphere.test'");
    for (const [city,country,lat,lng,properties] of catalog) {
      const {rows:[destination]}=await db.query(`INSERT INTO destinations(name,country,latitude,longitude)
        VALUES($1,$2,$3,$4) ON CONFLICT(name) DO UPDATE SET name=excluded.name RETURNING id`,[city,country,lat,lng]);
      for (const [index,name] of properties.entries()) {
        const {rows:[property]}=await db.query(`INSERT INTO properties(destination_id,manager_id,name,description,rating,amenities)
          VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(destination_id,name) DO UPDATE SET name=excluded.name RETURNING id`,
          [destination.id,manager.id,name,`An intimate stay in ${city} with thoughtful spaces for slow mornings and easy days exploring ${country}.`,
           [4.9,4.7,4.8][index],["Wi-Fi","Breakfast",index===1?"Pool":"Terrace"]]);
        for (const [roomIndex,room] of ["Deluxe room","Corner suite"].entries()) {
          const start=11600 + destination.id*400 + index*1000 + roomIndex*6200;
          const {rows:[type]}=await db.query(`INSERT INTO room_types(property_id,name,capacity,base_cents)
            VALUES($1,$2,$3,$4) ON CONFLICT(property_id,name) DO UPDATE SET name=excluded.name RETURNING id`,
            [property.id,room,roomIndex?4:2,start]);
          await db.query(`INSERT INTO rooms(room_type_id,label) SELECT $1,i::text FROM generate_series(1,$2::int) i
            ON CONFLICT(room_type_id,label) DO NOTHING`,[type.id,roomIndex?1:2]);
          await db.query(`INSERT INTO rate_plans(room_type_id,name,discount_percent,cancellation_percent)
            VALUES($1,'Flexible',0,0),($1,'Advance purchase',12,100) ON CONFLICT(room_type_id,name) DO NOTHING`,[type.id]);
          await db.query(`INSERT INTO seasonal_rates SELECT $1,daterange(CURRENT_DATE+60,CURRENT_DATE+90,'[)'),$2
            WHERE NOT EXISTS (SELECT 1 FROM seasonal_rates WHERE room_type_id=$1)`,[type.id,start+3500]);
        }
      }
    }
    await db.query(await readFile(new URL("../../database/seeds/reservation-examples.sql",import.meta.url),"utf8"));
    await db.query(`INSERT INTO reservation_guests(reservation_id,guest_number,name)
      SELECT id,1,guest_name FROM reservations WHERE request_hash='synthetic-seed' ON CONFLICT DO NOTHING`);
    console.log("Synthetic catalog and demo accounts ready");
  });
} finally { await pool.end(); }
