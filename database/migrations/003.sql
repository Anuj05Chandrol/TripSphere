CREATE TABLE roles (
 name text PRIMARY KEY
);
INSERT INTO roles(name) VALUES('traveler'),('manager'),('support'),('admin');
ALTER TABLE users ADD CONSTRAINT users_role_fk FOREIGN KEY (role) REFERENCES roles(name);
CREATE VIEW user_roles AS SELECT id AS user_id,role FROM users;
CREATE VIEW inventory_holds AS
 SELECT id,user_id,room_id,stay,state,expires_at
 FROM reservations WHERE state IN ('HOLD','PENDING_PAYMENT','EXPIRED');
