// This file runs on the server, never in the browser.
// GET loads bookings from the database and POST saves a new one.
 
import { Pool } from "pg";
import { checkTime, DURATIONS, formatDate, OPEN, startTimes, toDate, type Booking } from "../../booking-rules";
 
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
 
// Explains the usual setup mistakes in plain words. The full error is in the Command Prompt window.
function databaseProblem(error: unknown) {
  console.error(error);
  const { code, message } = error as { code?: string; message?: string };
  if (message === "NO_DATABASE_URL") return refuse("DATABASE_URL is missing. Add it to .env.local, then restart the app.", 500);
  if (code === "28P01") return refuse("The database refused the password. Correct it in .env.local, then restart the app.", 500);
  if (code === "42P01") return refuse("The database has no tables yet. Run setup.sql.", 500);
  return refuse("The database is not answering. Check that the PostgreSQL service is running on this computer.", 500);
}
 
// Sends back the bookings for the chosen date and for today
export async function GET(request: Request) {
  const date = new URL(request.url).searchParams.get("date");
  if (!isDate(date)) return refuse("Choose a valid date.");
 
  try {
    const result = await getPool().query<BookingRow>(
      `SELECT ${COLUMNS} FROM bookings
       WHERE (starts_at >= $1 AND starts_at < $2) OR (starts_at >= $3 AND starts_at < $4)
       ORDER BY starts_at`,
      [...wholeDay(date), ...wholeDay(formatDate(new Date()))]
    );
    return Response.json({ bookings: result.rows.map(toBooking) });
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
    if (attendees > room.capacity) return refuse(`${room.name} is too small. It seats ${room.capacity}.`);
 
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
      // The rules in setup.sql refuse overlaps, even if two people press Book together
      const { constraint } = error as { constraint?: string };
      if (constraint === "no_double_booking") return refuse(`${room.name} has just been booked for that time. Pick another time or room.`, 409);
      if (constraint === "no_person_clash") return refuse(`${bookedBy} already has a meeting at that time. Pick another time.`, 409);
      throw error;
    }
  } catch (error) {
    return databaseProblem(error);
  }
}
 