-- Run this once on the database you already have. It keeps every booking.
-- Everything between BEGIN and COMMIT happens together, or not at all.
-- Running it a second time does no harm.
BEGIN;
 
-- PINs are no longer used
ALTER TABLE bookings DROP COLUMN IF EXISTS pin_hash;
DROP TABLE IF EXISTS pin_attempts;
 
-- One person may now book two rooms at the same time.
-- no_double_booking stays, so the same room still cannot be booked twice.
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS no_person_clash;
 
COMMIT;
 