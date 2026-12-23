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
    EXCLUDE USING gist (room_id WITH =, tstzrange(starts_at, ends_at) WITH &&),
  -- The same person cannot be in two meetings at once (ignores capitals and extra spaces)
  CONSTRAINT no_person_clash
    EXCLUDE USING gist (
      (lower(regexp_replace(btrim(booked_by), '\s+', ' ', 'g'))) WITH =,
      tstzrange(starts_at, ends_at) WITH &&
    )
);

INSERT INTO rooms (id, name, location, capacity, facilities) VALUES
  ('R001', 'Rose', 'Floor 1', 4,  '{"Whiteboard"}'),
  ('R002', 'Lotus', 'Floor 1', 6,  '{"Whiteboard","Video Conferencing"}'),
  ('R003', 'Sunflower', 'Floor 2', 8,  '{"Video Conferencing"}'),
  ('R004', 'Jasmine', 'Floor 2', 10, '{"Whiteboard","Video Conferencing","Display"}'),
  ('R005', 'Lavender', 'Floor 3', 12, '{"Video Conferencing","Display"}');
