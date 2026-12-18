WITH notices AS (
 SELECT * FROM (VALUES
  (1,'CONFIRMED','paid'), (2,'CANCELLED',NULL), (3,'REFUNDED','refunded'),
  (4,'PAYMENT_FAILED','declined'), (5,'EXPIRED',NULL), (6,'PENDING_PAYMENT','pending')) stages(n,state,payment_status)
), target AS (
 SELECT u.id user_id,r.id room_id,p.id plan_id,n.n,n.state,n.payment_status
 FROM notices n CROSS JOIN LATERAL (
   SELECT r.id,r.room_type_id FROM rooms r JOIN room_types t ON t.id=r.room_type_id
   WHERE t.property_id=(SELECT min(id) FROM properties) ORDER BY r.id LIMIT 1
 ) r JOIN rate_plans p ON p.room_type_id=r.room_type_id AND p.name='Flexible'
 JOIN users u ON u.email='traveler@tripsphere.test'
), seeded AS (
 INSERT INTO reservations
 (user_id,room_id,plan_id,stay,state,expires_at,amount_cents,cancellation_percent,guest_name,guests,request_key,request_hash)
 SELECT user_id,room_id,plan_id,daterange(CURRENT_DATE-30+n*2,CURRENT_DATE-28+n*2,'[)'),
 state,CASE WHEN state='PENDING_PAYMENT' THEN clock_timestamp()+interval '10 minutes' ELSE now()-interval '1 day' END,
 22000,0,'Alex Morgan',1,'demo-example-'||n,'synthetic-seed'
 FROM target ON CONFLICT(user_id,request_key) DO NOTHING RETURNING id,user_id,request_key,state
), paid AS (
 INSERT INTO payments(reservation_id,amount_cents,status)
 SELECT s.id,22000,t.payment_status FROM seeded s JOIN target t ON s.request_key='demo-example-'||t.n
 WHERE t.payment_status IS NOT NULL RETURNING id,reservation_id,status
), refunds_created AS (
 INSERT INTO refunds(payment_id,amount_cents) SELECT id,22000 FROM paid WHERE status='refunded'
), cancellations_created AS (
 INSERT INTO cancellations(reservation_id,actor_id) SELECT id,user_id FROM seeded WHERE state IN ('CANCELLED','REFUNDED')
)
INSERT INTO audit_logs(reservation_id,actor_id,action) SELECT id,user_id,'SYNTHETIC SEED '||state FROM seeded;
