CREATE TABLE reservation_guests (
 reservation_id uuid NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
 guest_number integer NOT NULL CHECK (guest_number BETWEEN 1 AND 12),
 name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 100),
 PRIMARY KEY (reservation_id,guest_number)
);
INSERT INTO reservation_guests(reservation_id,guest_number,name)
 SELECT id,1,guest_name FROM reservations;
