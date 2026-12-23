"use client";

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { checkTime, CLOSE, DURATIONS, formatDate, formatTime, OPEN, startTimes, STEP, toDate, type Booking } from "./booking-rules";

type Room = {
  id: string;
  name: string;
  location: string;
  capacity: number;
  facilities: string[];
};

const rooms: Room[] = [
  { id: "R001", name: "Rose", location: "Floor 1", capacity: 4, facilities: ["Whiteboard"] },
  { id: "R002", name: "Lotus", location: "Floor 1", capacity: 6, facilities: ["Whiteboard", "Video Conferencing"] },
  { id: "R003", name: "Sunflower", location: "Floor 2", capacity: 8, facilities: ["Video Conferencing"] },
  { id: "R004", name: "Jasmine", location: "Floor 2", capacity: 10, facilities: ["Whiteboard", "Video Conferencing", "Display"] },
  { id: "R005", name: "Lavender", location: "Floor 3", capacity: 12, facilities: ["Video Conferencing", "Display"] },
];

const LONGEST = Math.max(...DURATIONS);
const BOOKED_COLOR = "rgb(142, 166, 215)";
const REFRESH_SECONDS = 5; // how often to look for bookings made in other browsers

// The boxes on the day bar, from opening to closing time
const barTimes: number[] = [];
for (let time = OPEN; time < CLOSE; time += STEP) {
  barTimes.push(time);
}

const hourMarks: number[] = [];
for (let time = OPEN; time <= CLOSE; time += 60) {
  hourMarks.push(time);
}

// Turns 2026-12-22 into text like Tue 22 Dec
function formatDay(date: string) {
  return toDate(date, OPEN).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

function people(count: number) {
  return count === 1 ? "1 person" : `${count} people`;
}

// How far along the day bar a time is, as a percentage. Later than closing counts as the end.
function dayPercent(minutes: number) {
  return ((Math.min(minutes, CLOSE) - OPEN) / (CLOSE - OPEN)) * 100;
}

// Treats "Asha Rao" and " asha  rao" as the same person
function sameName(a: string, b: string) {
  const tidy = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();
  return tidy(a) === tidy(b);
}

// The colour guide shown below the meeting form
const colorKey = [
  { name: "White", meaning: "free, so you can pick it.", look: "border border-stone-300 bg-white" },
  { name: "Green outline", meaning: "the time you have picked.", look: "border-2 border-green-900 bg-green-700/20" },
  { name: "Blue", meaning: "already booked. Point at it or tap it to see the details.", look: "", color: BOOKED_COLOR },
  { name: "Grey", meaning: "not available, because the time has passed or it is a weekend.", look: "bg-stone-200" },
];

// Looks shared by several boxes: change them here once
const fieldStyle =
  "mt-1.5 block h-11 w-full rounded-lg border border-stone-300 bg-white px-3 text-base outline-none focus:border-green-800 focus:ring-2 focus:ring-green-800/25";
const labelStyle = "block text-sm font-medium text-stone-700";

const arrowStyle =
  "flex size-11 cursor-pointer items-center justify-center rounded-lg hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-35";

function Arrow({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

// The details that open above a booked slot
function BookingCard({ booking }: { booking: Booking }) {
  const middle = (dayPercent(booking.start) + dayPercent(booking.end)) / 2;
  return (
    <div role="tooltip" className="pointer-events-none absolute inset-x-0 bottom-full z-10 mb-2.5">
      <div
        className="relative w-48 -translate-x-1/2 overflow-hidden rounded-xl border border-stone-200 bg-white shadow-xl"
        style={{ left: `clamp(6rem, ${middle}%, calc(100% - 6rem))` }}
      >
        <div className="px-3 py-1.5" style={{ backgroundColor: BOOKED_COLOR }}>
          <p className="line-clamp-2 text-sm font-semibold text-stone-900 wrap-anywhere">{booking.title}</p>
        </div>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 px-3 py-2 text-xs">
          <dt className="text-stone-500">Name</dt>
          <dd className="font-medium wrap-anywhere">{booking.bookedBy}</dd>
          <dt className="text-stone-500">People</dt>
          <dd className="font-medium">{booking.attendees}</dd>
          <dt className="text-stone-500">Duration</dt>
          <dd className="font-medium">{booking.end - booking.start} minutes</dd>
          <dt className="text-stone-500">Time</dt>
          <dd className="font-medium">{formatTime(booking.start)} to {formatTime(booking.end)}</dd>
        </dl>
      </div>
      <div className="absolute -bottom-1.5 size-3 -translate-x-1/2 rotate-45 border-b border-r border-stone-200 bg-white" style={{ left: `${middle}%` }} />
    </div>
  );
}

// Repeats one petal in a circle around the middle of the picture
function Petals({ count, path, color, turn = 0 }: { count: number; path: string; color: string; turn?: number }) {
  return Array.from({ length: count }, (_, i) => (
    <path key={i} d={path} fill={color} transform={`rotate(${turn + (360 / count) * i} 28 28)`} />
  ));
}

// The drawing for each room name. A new room needs its own drawing here.
const flowers: Record<string, { background: string; drawing: ReactNode }> = {
  Rose: {
    background: "#ffe4e6",
    drawing: (
      <>
        <path d="M10 40 Q4 50 14 52 Q24 50 22 40 Z M46 40 Q52 50 42 52 Q32 50 34 40 Z" fill="#3f7d3a" />
        <Petals count={5} path="M28 28 C12 24 14 7 28 7 C42 7 44 24 28 28 Z" color="#b3132b" />
        <Petals count={5} path="M28 28 C17 25 18 13 28 13 C38 13 39 25 28 28 Z" color="#d42a42" turn={36} />
        <circle cx="28" cy="28" r="8.5" fill="#a50f26" />
        <path d="M28 28 q3 -3 4 1 q0 5 -5 4 q-6 -2 -4 -7 q4 -6 10 -2" fill="none" stroke="#f58a9a" strokeWidth="1.8" strokeLinecap="round" />
      </>
    ),
  },
  Lotus: {
    background: "#e0f2f1",
    drawing: (
      <>
        <ellipse cx="28" cy="44" rx="23" ry="5" fill="#4c9a72" />
        <path d="M28 43 C10 44 4 34 4 27 C15 27 24 33 28 43 Z M28 43 C46 44 52 34 52 27 C41 27 32 33 28 43 Z" fill="#f7a8c4" />
        <path d="M28 43 C14 39 10 26 13 16 C24 22 29 32 28 43 Z M28 43 C42 39 46 26 43 16 C32 22 27 32 28 43 Z" fill="#ef7fa8" />
        <path d="M28 43 C16 33 19 18 28 9 C37 18 40 33 28 43 Z" fill="#fbc4d8" />
      </>
    ),
  },
  Sunflower: {
    background: "#dff1fb",
    drawing: (
      <>
        <Petals count={14} path="M28 24 C22 16 25 8 28 3 C31 8 34 16 28 24 Z" color="#f0a500" />
        <Petals count={14} path="M28 24 C23 17 25 10 28 6 C31 10 33 17 28 24 Z" color="#ffcb2e" turn={13} />
        <circle cx="28" cy="28" r="10.5" fill="#5b3413" />
        <circle cx="28" cy="28" r="6" fill="#7d4c20" />
      </>
    ),
  },
  Jasmine: {
    background: "#3f7d4f",
    drawing: (
      <>
        <Petals count={5} path="M28 28 C16 20 20 8 28 4 C36 8 40 20 28 28 Z" color="#ffffff" />
        <Petals count={5} path="M27.5 24 L28 12 L28.5 24 Z" color="#d5dfcf" />
        <circle cx="28" cy="28" r="4" fill="#f4c430" />
      </>
    ),
  },
  Lavender: {
    background: "#efeafc",
    drawing: (
      <>
        <path d="M28 54 V14 M28 50 Q18 48 15 39 M28 50 Q38 48 41 39" fill="none" stroke="#5d8a4a" strokeWidth="2.2" strokeLinecap="round" />
        {[13, 19, 25, 31, 37].map((y, i) => (
          <g key={y} fill={i % 2 === 0 ? "#7a5cc7" : "#957bdb"}>
            <ellipse cx={24 - i * 0.7} cy={y} rx="4.6" ry="3.2" transform={`rotate(35 ${24 - i * 0.7} ${y})`} />
            <ellipse cx={32 + i * 0.7} cy={y} rx="4.6" ry="3.2" transform={`rotate(-35 ${32 + i * 0.7} ${y})`} />
          </g>
        ))}
        <ellipse cx="28" cy="7.5" rx="3.2" ry="4.6" fill="#957bdb" />
      </>
    ),
  },
};

// The flower picture beside each room name
function RoomPicture({ name }: { name: string }) {
  const flower = flowers[name];
  return (
    <svg viewBox="0 0 56 56" className="size-16 shrink-0 rounded-xl" style={{ backgroundColor: flower?.background ?? "#f5f5f4" }} aria-hidden="true">
      {flower?.drawing}
    </svg>
  );
}

// A small highlighted label, used for floor, seats and facilities
function Tag({ children, strong = false }: { children: ReactNode; strong?: boolean }) {
  return (
    <li className={`rounded-md px-2 py-0.5 text-sm ${strong ? "bg-green-100 font-semibold text-green-950" : "bg-amber-50 text-amber-950 ring-1 ring-inset ring-amber-200"}`}>
      {children}
    </li>
  );
}

export default function Home() {
  const [now, setNow] = useState<Date | null>(null);
  const [pickedDate, setPickedDate] = useState<string | null>(null); // null until you choose one
  const [pickedStart, setPickedStart] = useState(OPEN);
  const [duration, setDuration] = useState(30);
  const [title, setTitle] = useState("");
  const [bookedBy, setBookedBy] = useState("");
  const [attendees, setAttendees] = useState(1);
  const [notes, setNotes] = useState("");
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loadedDate, setLoadedDate] = useState(""); // the date whose bookings have arrived
  const [loadProblem, setLoadProblem] = useState("");
  const [refresh, setRefresh] = useState(0); // adding 1 loads the bookings again straight away
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null); // what happened after pressing Book
  const [shownBooking, setShownBooking] = useState(""); // id of the booking whose details are open
  // Remembers a drag on a day bar: the box it began on, and whether it is moving the picked time
  const drag = useRef<{ from: number; last: number; moving: boolean; offset: number; moved: boolean } | null>(null);

  // Keep the current time up to date, once a second
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const today = now ? formatDate(now) : "";
  const date = pickedDate ?? today; // start on today's date

  // Load the bookings from the database now, every few seconds, and when you come back to this tab
  useEffect(() => {
    if (!date) return;
    let current = true; // turns false when the date changes, so late answers are ignored
    async function load() {
      try {
        const response = await fetch(`/api/bookings?date=${date}`, { cache: "no-store" });
        const data = await response.json();
        if (!current) return;
        if (response.ok) {
          setBookings(data.bookings);
          setLoadedDate(date);
        }
        setLoadProblem(response.ok ? "" : data.error);
      } catch {
        if (current) setLoadProblem("Cannot reach the app. Check that npm run dev is still running.");
      }
    }
    load();
    const timer = setInterval(load, REFRESH_SECONDS * 1000);
    window.addEventListener("focus", load);
    return () => {
      current = false;
      clearInterval(timer);
      window.removeEventListener("focus", load);
    };
  }, [date, today, refresh]);

  if (!now) return <main className="flex-1 bg-white p-8 font-sans text-stone-600">Loading...</main>;

  const lastDay = formatDate(new Date(now.getFullYear(), now.getMonth() + 1, 0));

  // Offer only start times that are still to come
  const openTimes = startTimes.filter((time) => !date || toDate(date, time) > now);
  const start = openTimes.includes(pickedStart) ? pickedStart : openTimes[0] ?? OPEN;
  const end = start + duration;

  const timeProblem = checkTime(date, start, now);
  let problem = loadProblem || timeProblem;
  if (!problem && loadedDate !== date) problem = "Loading bookings...";

  // One person cannot be in two meetings at once, even in different rooms
  const clash = bookings.find(
    (b) => b.date === date && start < b.end && end > b.start && sameName(b.bookedBy, bookedBy)
  );
  if (!problem && clash) {
    const roomName = rooms.find((room) => room.id === clash.roomId)?.name;
    problem = `${clash.bookedBy} already has a meeting in ${roomName} from ${formatTime(clash.start)} to ${formatTime(clash.end)}. Pick another time.`;
  }
  if (!problem && !title.trim()) problem = "Enter a meeting title.";
  if (!problem && !bookedBy.trim()) problem = "Enter your name.";
  if (!problem && (!Number.isInteger(attendees) || attendees < 1)) problem = "Enter how many people will attend.";

  function isFree(roomId: string, from = start, to = end) {
    return !bookings.some(
      (b) => b.roomId === roomId && b.date === date && from < b.end && to > b.start
    );
  }

  // Can this stretch of the day bar be picked? It must be still to come and free.
  function canPick(roomId: string, from: number, to: number) {
    return checkTime(date, from, new Date()) === "" && isFree(roomId, from, to);
  }

  // Fills in the Start and Duration fields
  function pickTime(from: number, to: number) {
    setPickedStart(from);
    setDuration(to - from);
    setResult(null);
  }

  // Which box of the bar is under the mouse or finger
  function timeAt(e: PointerEvent<HTMLDivElement>) {
    const bar = e.currentTarget.getBoundingClientRect();
    const box = Math.floor(((e.clientX - bar.left) / bar.width) * barTimes.length);
    return barTimes[Math.min(Math.max(box, 0), barTimes.length - 1)];
  }

  // Moves the chosen date back or forward
  function changeDay(days: number) {
    const day = toDate(date || today, OPEN);
    day.setDate(day.getDate() + days);
    setPickedDate(formatDate(day));
    setResult(null);
  }

  // Opens the details of the booking under the mouse or finger, or closes them if there is none
  function showBookingAt(e: PointerEvent<HTMLDivElement>, roomId: string) {
    const time = timeAt(e);
    const booking = bookings.find(
      (b) => b.roomId === roomId && b.date === date && time < b.end && time + STEP > b.start
    );
    setShownBooking(booking?.id ?? "");
  }

  function startDrag(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    const time = timeAt(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    const moving = !timeProblem && time >= start && time < end;
    drag.current = { from: time, last: time, moving, offset: time - start, moved: false };
  }

  function moveDrag(e: PointerEvent<HTMLDivElement>, roomId: string) {
    const d = drag.current;
    if (!d) {
      showBookingAt(e, roomId);
      return;
    }
    const time = timeAt(e);
    if (time === d.last) return;
    d.last = time;
    d.moved = true;

    if (d.moving) {
      // Slide the picked time along, keeping its length
      const from = Math.min(Math.max(time - d.offset, OPEN), CLOSE - STEP);
      if (canPick(roomId, from, from + duration)) pickTime(from, from + duration);
      return;
    }

    // Stretch a new time from where the drag began, stopping at anything not free
    if (!canPick(roomId, d.from, d.from + STEP)) return;
    let from = d.from;
    let to = d.from + STEP;
    while (to <= time && to - from < LONGEST && canPick(roomId, from, to + STEP)) to += STEP;
    while (from > time && to - from < LONGEST && canPick(roomId, from - STEP, to)) from -= STEP;
    pickTime(from, to);
  }

  function endDrag(e: PointerEvent<HTMLDivElement>, roomId: string) {
    const d = drag.current;
    drag.current = null;
    showBookingAt(e, roomId);
    if (!d || d.moved) return;
    // A plain click: keep the chosen duration, or shorten it to fit the gap
    if (!canPick(roomId, d.from, d.from + STEP)) return;
    let to = d.from + STEP;
    while (to - d.from < duration && canPick(roomId, d.from, to + STEP)) to += STEP;
    pickTime(d.from, to);
  }

  async function book(room: Room) {
    // Check the time again at the moment of the click
    if (saving || problem || checkTime(date, start, new Date())) return;
    if (!isFree(room.id) || attendees > room.capacity) return;
    setSaving(true);
    setResult(null);
    try {
      // The server checks everything again, then saves the booking in the database
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, bookedBy, attendees, notes, roomId: room.id, date, start, end }),
      });
      const data = await response.json();
      if (response.ok) {
        setResult({ ok: true, text: `${room.name} is booked for ${formatDay(date)}, ${formatTime(start)} to ${formatTime(end)}.` });
        setTitle("");
        setNotes("");
      } else {
        setResult({ ok: false, text: data.error });
      }
    } catch {
      setResult({ ok: false, text: "Cannot reach the app, so the booking may not be saved. Check the room's bar before trying again." });
    }
    setSaving(false);
    setRefresh((count) => count + 1);
  }

  // Only today's bookings are listed, earliest first
  const todaysBookings = bookings.filter((b) => b.date === today).sort((a, b) => a.start - b.start);

  return (
    <main onPointerDown={() => setShownBooking("")} className="flex-1 bg-white font-sans text-stone-900 [color-scheme:light]">
      <header className="bg-green-950 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-4 px-4 py-8 sm:px-8">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Meeting Room Booking</h1>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="flex items-center rounded-lg bg-white/10">
              <button type="button" aria-label="Previous date" onClick={() => changeDay(-1)} className={arrowStyle}>
                <Arrow path="M12.5 4 L6.5 10 L12.5 16" />
              </button>
              <span aria-live="polite" className="w-28 text-center font-semibold">{formatDay(date || today)}</span>
              <button type="button" aria-label="Next date" onClick={() => changeDay(1)} disabled={date >= lastDay} className={arrowStyle}>
                <Arrow path="M7.5 4 L13.5 10 L7.5 16" />
              </button>
            </div>
            {date !== today && (
              <button
                type="button"
                onClick={() => { setPickedDate(null); setResult(null); }}
                className="h-11 cursor-pointer rounded-lg px-3 font-semibold underline underline-offset-4 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white"
              >
                Back to today
              </button>
            )}
            <p className="text-green-100">Time now {formatTime(now.getHours() * 60 + now.getMinutes())}</p>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-8 sm:px-8 lg:grid-cols-[340px_minmax(0,1fr)]">
        {/* Left side: the booking form and the colour guide. Changing any field clears the success message. */}
        <div className="space-y-6 self-start">
          <form onSubmit={(e) => e.preventDefault()} onChange={() => setResult(null)} className="space-y-5 rounded-2xl bg-green-50 p-5 sm:p-6">
            <h2 className="text-xl font-semibold">Your meeting</h2>

            <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3">
              <label className={labelStyle}>
                Date
                <input type="date" min={today} max={lastDay} value={date} onChange={(e) => setPickedDate(e.target.value)} className={fieldStyle} />
              </label>
              <label className={labelStyle}>
                Start
                <select value={start} onChange={(e) => setPickedStart(Number(e.target.value))} className={fieldStyle}>
                  {openTimes.length === 0 && <option value={start}>None left</option>}
                  {openTimes.map((time) => (
                    <option key={time} value={time}>{formatTime(time)}</option>
                  ))}
                </select>
              </label>
            </div>

            {timeProblem && <p className="text-sm font-medium text-red-700">{timeProblem}</p>}

            <fieldset>
              <legend className={labelStyle}>Duration in minutes</legend>
              <div className="mt-1.5 grid grid-cols-4 gap-2">
                {DURATIONS.map((mins) => (
                  <label
                    key={mins}
                    className="flex h-11 cursor-pointer items-center justify-center rounded-lg border border-stone-300 bg-white font-medium hover:border-green-800 has-checked:border-green-800 has-checked:bg-green-800 has-checked:text-white has-focus-visible:ring-2 has-focus-visible:ring-green-800/40"
                  >
                    <input type="radio" name="duration" value={mins} checked={duration === mins} onChange={() => setDuration(mins)} className="sr-only" />
                    {mins}
                  </label>
                ))}
              </div>
            </fieldset>

            <label className={labelStyle}>
              Meeting title
              <input value={title} onChange={(e) => setTitle(e.target.value)} className={fieldStyle} />
            </label>
            <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3">
              <label className={labelStyle}>
                Your name
                <input value={bookedBy} onChange={(e) => setBookedBy(e.target.value)} className={fieldStyle} />
              </label>
              <label className={labelStyle}>
                People
                <input type="number" min={1} value={attendees || ""} onChange={(e) => setAttendees(Number(e.target.value))} className={fieldStyle} />
              </label>
            </div>
            <label className={labelStyle}>
              Notes (optional)
              <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className={`${fieldStyle} h-auto py-2`} />
            </label>
          </form>

          <section>
            <h2 className="font-semibold">What the colours mean</h2>
            <ul className="mt-3 space-y-3 text-sm text-stone-700">
              {colorKey.map((item) => (
                <li key={item.name} className="flex items-start gap-3">
                  <span className={`mt-0.5 h-5 w-8 shrink-0 rounded ${item.look}`} style={{ backgroundColor: item.color }} />
                  <span><strong className="font-semibold text-stone-900">{item.name}:</strong> {item.meaning}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Right side: the rooms, then the bookings */}
        <div className="min-w-0">
          <h2 className="text-2xl font-bold tracking-tight">Choose a room</h2>
          <p role="status" className={`mt-1 ${loadProblem || result?.ok === false ? "font-medium text-red-700" : result?.ok ? "font-semibold text-green-800" : "text-stone-600"}`}>
            {loadProblem || result?.text || problem || `${formatDay(date)}, ${formatTime(start)} to ${formatTime(end)}, for ${people(attendees)}.`}
          </p>

          {date && (
            <p className="mt-1 text-sm text-stone-600">
              Click a time on any bar, or drag across it to choose how long. To start at {formatTime(CLOSE)}, use the Start list.
            </p>
          )}

          <ul className="mt-4 divide-y divide-stone-200 border-y border-stone-200">
            {rooms.map((room) => {
              const free = isFree(room.id);
              const fits = attendees <= room.capacity;
              const dayBookings = bookings.filter((b) => b.roomId === room.id && b.date === date);
              const shown = dayBookings.find((b) => b.id === shownBooking);
              return (
                <li key={room.id} className="py-5">
                  <div className="flex items-center gap-4">
                    <RoomPicture name={room.name} />
                    <div className="min-w-0 flex-1">
                      <h3 className="text-lg font-semibold">{room.name}</h3>
                      <ul className="mt-1.5 flex flex-wrap gap-1.5">
                        <Tag strong>{room.location}</Tag>
                        <Tag strong>Seats {room.capacity}</Tag>
                        {room.facilities.map((facility) => (
                          <Tag key={facility}>{facility}</Tag>
                        ))}
                      </ul>
                    </div>
                    <button
                      type="button"
                      onClick={() => book(room)}
                      disabled={saving || problem !== "" || !free || !fits}
                      className="min-h-11 max-w-32 shrink-0 cursor-pointer rounded-lg bg-green-800 px-5 leading-tight sm:max-w-none font-semibold text-white outline-offset-2 hover:bg-green-900 focus-visible:outline-2 focus-visible:outline-green-800 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-500"
                    >
                      {!free ? "Slot has been booked" : !fits ? "Too small" : "Book"}
                    </button>
                  </div>

                  {/* The office day as a bar. Click or drag on it to pick a time. */}
                  {date && (
                    <div className="relative mt-4">
                      {shown && <BookingCard booking={shown} />}
                      <div
                        data-bar={room.name}
                        onPointerDown={startDrag}
                        onPointerMove={(e) => moveDrag(e, room.id)}
                        onPointerUp={(e) => endDrag(e, room.id)}
                        onPointerLeave={(e) => { if (e.pointerType === "mouse") setShownBooking(""); }}
                        onPointerCancel={() => { drag.current = null; }}
                        className="relative flex h-11 touch-pan-y select-none overflow-hidden rounded-md border border-stone-300 bg-white"
                      >
                        {barTimes.map((time) => {
                          const past = checkTime(date, time, now) !== "";
                          return (
                            <div
                              key={time}
                              title={past ? `${formatTime(time)}, not available` : formatTime(time)}
                              className={`flex-1 border-l first:border-l-0 ${time % 60 === 0 ? "border-stone-300" : "border-stone-100"} ${past ? "cursor-not-allowed bg-stone-200" : "cursor-pointer hover:bg-green-100"}`}
                            />
                          );
                        })}
                        {dayBookings.map((b) => (
                          <div
                            key={b.id}
                            role="img"
                            tabIndex={0}
                            aria-label={`${b.title}, booked by ${b.bookedBy} for ${people(b.attendees)}, ${formatTime(b.start)} to ${formatTime(b.end)}`}
                            onFocus={() => setShownBooking(b.id)}
                            onBlur={() => setShownBooking("")}
                            className="absolute inset-y-0 cursor-help border-x border-white"
                            style={{ left: `${dayPercent(b.start)}%`, width: `${dayPercent(b.end) - dayPercent(b.start)}%`, backgroundColor: BOOKED_COLOR }}
                          />
                        ))}
                        {!timeProblem && (
                          <div
                            data-picked
                            className={`absolute inset-y-0 cursor-grab rounded-md border-2 border-green-900 active:cursor-grabbing ${free ? "bg-green-700/20" : ""}`}
                            style={{ left: `${dayPercent(start)}%`, width: `${dayPercent(end) - dayPercent(start)}%` }}
                          />
                        )}
                      </div>
                      <div className="relative mt-1 h-4 text-xs text-stone-500">
                        {hourMarks.map((time, i) => (
                          <span
                            key={time}
                            className={`absolute ${i % 3 === 0 ? "" : "hidden sm:block"} ${time === OPEN ? "" : time === CLOSE ? "-translate-x-full" : "-translate-x-1/2"}`}
                            style={{ left: `${dayPercent(time)}%` }}
                          >
                            {formatTime(time)}
                          </span>
                        ))}
                      </div>
                      {!timeProblem && (
                        <p className="mt-1 text-sm font-medium text-green-900">Picked: {formatTime(start)} to {formatTime(end)}</p>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          <h2 className="mt-12 text-2xl font-bold tracking-tight">Today&apos;s bookings</h2>
          <p className="mt-1 text-stone-600">
            This list shows only today&apos;s bookings, {formatDay(today)}. To check another day, use the arrows at the top and look for blue on the room bars.
          </p>
          {todaysBookings.length === 0 && <p className="mt-4 font-medium">No bookings for today yet.</p>}
          <ul className="mt-4 space-y-3">
            {todaysBookings.map((b) => {
              const room = rooms.find((r) => r.id === b.roomId);
              return (
                <li key={b.id} className="flex flex-wrap items-center gap-4 rounded-xl border border-stone-200 p-4">
                  <RoomPicture name={room?.name ?? ""} />
                  <div className="min-w-0 flex-1 basis-48 wrap-anywhere">
                    <h3 className="font-semibold">{b.title}</h3>
                    <p className="text-sm text-stone-600">
                      {room?.name}, {formatDay(b.date)}, {formatTime(b.start)} to {formatTime(b.end)}
                    </p>
                    <p className="text-sm text-stone-600">Booked by {b.bookedBy} for {people(b.attendees)}</p>
                    {b.notes && <p className="mt-1 text-sm">Notes: {b.notes}</p>}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </main>
  );
}
