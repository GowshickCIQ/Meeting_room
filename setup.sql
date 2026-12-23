-- For a new, empty database only. If you already have the tables, run update-2.sql instead.
 
-- Lets the no-overlap rule below compare room ids
CREATE EXTENSION IF NOT EXISTS btree_gist;
 
CREATE TABLE rooms (
  id         text PRIMARY KEY,
  name       text NOT NULL UNIQUE,
  location   text NOT NULL,
  capacity   integer NOT NULL CHECK (capacity > 0),
  facilities text[] NOT NULL DEFAULT '{}'
);
 
CREATE TABLE bookings (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id    text NOT NULL REFERENCES rooms (id),
  title      text NOT NULL,
  booked_by  text NOT NULL,
  attendees  integer NOT NULL CHECK (attendees > 0),
  notes      text NOT NULL DEFAULT '',
  starts_at  timestamptz NOT NULL,
  ends_at    timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  -- The same room cannot have two bookings that overlap
  CONSTRAINT no_double_booking
    EXCLUDE USING gist (room_id WITH =, tstzrange(starts_at, ends_at) WITH &&)
);
 
INSERT INTO rooms (id, name, location, capacity, facilities) VALUES
  ('R001', 'Orchid', 'Floor 1', 4,  '{"Whiteboard"}'),
  ('R002', 'Jasmine', 'Floor 1', 6,  '{"Whiteboard","Video Conferencing"}'),
  ('R003', 'Lavender', 'Floor 2', 8,  '{"Video Conferencing"}'),
  ('R004', 'Lotus', 'Floor 2', 10, '{"Whiteboard","Video Conferencing","Display"}'),
  ('R005', 'Tulip', 'Floor 3', 12, '{"Video Conferencing","Display"}');
 