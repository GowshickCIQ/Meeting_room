// This file runs on the server, never in the browser.
// GET loads rooms and bookings, POST saves a new booking and DELETE cancels one.
 
import { Pool } from "pg";
import { checkTime, DURATIONS, formatDate, OPEN, startTimes, toDate, type Booking, type Room } from "../../booking-rules";
 
// How a booking looks in the database
type BookingRow = {
  id: string;
  room_id: string;
  title: string;
  booked_by: string;
  attendees: number;
  notes: string;
  starts_at: Date;
  ends_at: Date;
};
 
const COLUMNS = "id, room_id, title, booked_by, attendees, notes, starts_at, ends_at";
 
// Keep one set of database connections, even when the code reloads while you edit
const store = globalThis as unknown as { bookingPool?: Pool };
 
function getPool() {
  if (!process.env.DATABASE_URL) throw new Error("NO_DATABASE_URL");
  if (!store.bookingPool) {
    store.bookingPool = new Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 });
    // Without this, stopping the database would also stop the app
    store.bookingPool.on("error", (error) => console.error("Database connection lost:", error.message));
  }
  return store.bookingPool;
}
 
// The database keeps exact moments. The page uses a date and minutes after midnight.
// Both directions use this computer's time zone, so times come back as they were booked.
// If you later run the app somewhere else, give it the office time zone, such as TZ=America/Toronto.
function minutesOfDay(moment: Date) {
  return moment.getHours() * 60 + moment.getMinutes();
}
 
function toBooking(row: BookingRow): Booking {
  return {
    id: row.id,
    title: row.title,
    bookedBy: row.booked_by,
    attendees: row.attendees,
    notes: row.notes,
    roomId: row.room_id,
    date: formatDate(row.starts_at),
    start: minutesOfDay(row.starts_at),
    end: minutesOfDay(row.ends_at),
  };
}
 
// True only for real dates written like 2026-12-22
function isDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && formatDate(toDate(value, OPEN)) === value;
}
 
function refuse(error: string, status = 400) {
  return Response.json({ error }, { status });
}
 
// People using the page see one plain message. Whoever runs the app sees the cause in the Command Prompt window.
function databaseProblem(error: unknown) {
  const { code, message } = error as { code?: string; message?: string };
  let hint = "Check that the PostgreSQL service is running on this computer.";
  if (message === "NO_DATABASE_URL") hint = "DATABASE_URL is missing. Add it to .env.local, then restart the app.";
  if (code === "28P01") hint = "The database refused the password. Correct it in .env.local, then restart the app.";
  if (code === "42P01" || code === "42703") hint = "The database is missing a table or column. Run update-2.sql, or setup.sql if the database is new.";
  console.error("Database problem:", hint, error);
  return refuse("The booking system is not available right now. Please try again in a few minutes.", 500);
}
 
// Finds every booking made with this name, on every date. "Asha Rao" and " asha  rao" count as the same name.
async function findByName(name: string) {
  const found = await getPool().query<BookingRow>(
    `SELECT ${COLUMNS} FROM bookings
     WHERE lower(regexp_replace(btrim(booked_by), '\\s+', ' ', 'g')) = lower(regexp_replace(btrim($1), '\\s+', ' ', 'g'))
     ORDER BY starts_at`,
    [name]
  );
  return found.rows;
}
 
// With ?name=Asha, sends back the bookings made with that name on every date.
// With ?date=2026-12-22, sends back the rooms, and all bookings for that date and for today.
export async function GET(request: Request) {
  const search = new URL(request.url).searchParams;
  const date = search.get("date");
  const name = search.get("name");
 
  try {
    if (name !== null) {
      if (!name.trim()) return refuse("Enter the name you booked with.");
      return Response.json({ bookings: (await findByName(name)).map(toBooking) });
    }
 
    if (!isDate(date)) return refuse("Choose a valid date.");
    const rooms = await getPool().query<Room>("SELECT id, name, location, capacity, facilities FROM rooms ORDER BY id");
    const result = await getPool().query<BookingRow>(
      `SELECT ${COLUMNS} FROM bookings
       WHERE (starts_at >= $1 AND starts_at < $2) OR (starts_at >= $3 AND starts_at < $4)
       ORDER BY starts_at`,
      [...wholeDay(date), ...wholeDay(formatDate(new Date()))]
    );
    return Response.json({ rooms: rooms.rows, bookings: result.rows.map(toBooking) });
  } catch (error) {
    return databaseProblem(error);
  }
}
 
// Midnight at the start of a day, and midnight at the end of it
function wholeDay(date: string) {
  const from = toDate(date, 0);
  const to = new Date(from);
  to.setDate(to.getDate() + 1);
  return [from, to];
}
 
// Checks a booking and saves it. The page checks these rules too,
// but a request can skip the page, so the server has the final say.
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return refuse("The booking details did not arrive. Try again.");
 
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  const title = text(body.title);
  const bookedBy = text(body.bookedBy);
  const notes = text(body.notes);
  const roomId = text(body.roomId);
  const { date, start, end, attendees } = body;
 
  if (!isDate(date)) return refuse("Choose a valid date.");
  if (!startTimes.includes(start)) return refuse("Choose a start time from the list.");
  if (!DURATIONS.includes(end - start)) return refuse("Choose a duration from the list.");
  const timeProblem = checkTime(date, start, new Date());
  if (timeProblem) return refuse(timeProblem);
  if (!title) return refuse("Enter a meeting title.");
  if (!bookedBy) return refuse("Enter your name.");
  if (title.length > 200) return refuse("The meeting title is too long. Use up to 200 characters.");
  if (bookedBy.length > 100) return refuse("The name is too long. Use up to 100 characters.");
  if (notes.length > 2000) return refuse("The notes are too long. Use up to 2000 characters.");
  if (!Number.isInteger(attendees) || attendees < 1) return refuse("Enter how many people will attend.");
 
  try {
    const rooms = await getPool().query<{ name: string; capacity: number }>("SELECT name, capacity FROM rooms WHERE id = $1", [roomId]);
    const room = rooms.rows[0];
    if (!room) return refuse("That room does not exist.");
    if (attendees > room.capacity) return refuse(`${room.name} seats ${room.capacity}, you entered ${attendees}.`);
 
    try {
      // $1, $2 and so on keep what people type separate from the SQL, so it can never run as a command
      const saved = await getPool().query<BookingRow>(
        `INSERT INTO bookings (room_id, title, booked_by, attendees, notes, starts_at, ends_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING ${COLUMNS}`,
        [roomId, title, bookedBy, attendees, notes, toDate(date, start), toDate(date, end)]
      );
      return Response.json({ booking: toBooking(saved.rows[0]) }, { status: 201 });
    } catch (error) {
      // The no_double_booking rule in setup.sql refuses overlaps, even if two people press Book together
      const { constraint } = error as { constraint?: string };
      if (constraint === "no_double_booking") return refuse(`${room.name} has just been booked for that time. Pick another time or room.`, 409);
      throw error;
    }
  } catch (error) {
    return databaseProblem(error);
  }
}
 
// Cancels one booking. The name must match the booking, but nothing proves who typed it.
export async function DELETE(request: Request) {
  const search = new URL(request.url).searchParams;
  const id = search.get("id");
 
  try {
    const booking = (await findByName(search.get("name") ?? "")).find((row) => row.id === id);
    if (!booking) return refuse("That booking is no longer there. It may already be cancelled.", 404);
 
    const removed = await getPool().query("DELETE FROM bookings WHERE id = $1 AND starts_at > now()", [booking.id]);
    if (removed.rowCount === 0) return refuse("That meeting has already started, so it cannot be cancelled.", 409);
    return Response.json({ cancelled: booking.id });
  } catch (error) {
    return databaseProblem(error);
  }
}
 