"use client";
 
import { Fraunces } from "next/font/google";
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { checkTime, DAY_END, DURATIONS, formatDate, formatTime, lastBookingDay, LAST_START, OPEN, startTimes, STEP, toDate, type Booking, type Room } from "./booking-rules";
 
// The font for the app name. Next.js downloads it for you, and it is free to use.
const nameFont = Fraunces({ subsets: ["latin"], weight: "600" });
 
// The name grows with the screen. In each clamp: smallest size, share of the screen width, largest size.
const nameSize =
  "text-[clamp(1.4rem,7.6vw,3rem)] leading-tight sm:text-[clamp(2rem,6.3vw,3.25rem)] xl:text-[clamp(2.5rem,3.3vw,3.5rem)]";
 
const LONGEST = Math.max(...DURATIONS);
const BOOKED_COLOR = "rgb(142, 166, 215)";
const REFRESH_SECONDS = 30; // how often to look for bookings made in other browsers
const POPUP_SECONDS = 8; // how long the green message stays before it closes by itself
 
// The boxes on the day bar, from opening time to the latest a meeting can end
const barTimes: number[] = [];
for (let time = OPEN; time < DAY_END; time += STEP) {
  barTimes.push(time);
}
 
const hourMarks: number[] = [];
for (let time = OPEN; time <= DAY_END; time += 60) {
  hourMarks.push(time);
}
 
// Turns 2026-12-22 into text like Tue 22 Dec, and adds the year when it is not this year
function formatDay(date: string) {
  const day = toDate(date, OPEN);
  const year = day.getFullYear() === new Date().getFullYear() ? undefined : "numeric";
  return day.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year });
}
 
function people(count: number) {
  return count === 1 ? "1 person" : `${count} people`;
}
 
// How far along the day bar a time is, as a percentage
function dayPercent(minutes: number) {
  return ((minutes - OPEN) / (DAY_END - OPEN)) * 100;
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
  "flex size-8 cursor-pointer items-center justify-center rounded-full hover:bg-green-100 focus-visible:outline-2 focus-visible:outline-green-800 disabled:cursor-not-allowed disabled:opacity-35";
 
// The logo: a calendar page with a meeting table and chairs on it
function Logo() {
  return (
    <svg viewBox="0 0 48 48" className="size-12 shrink-0 sm:size-14 xl:size-16" aria-hidden="true">
      <rect x="4" y="7" width="40" height="37" rx="8" fill="#ffffff" />
      <path d="M4 17 V15 a8 8 0 0 1 8 -8 H36 a8 8 0 0 1 8 8 V17 Z" fill="#4ade80" />
      <rect x="13" y="3" width="4" height="9" rx="2" fill="#bbf7d0" />
      <rect x="31" y="3" width="4" height="9" rx="2" fill="#bbf7d0" />
      {[14.5, 21.5, 28.5].map((x) => (
        <g key={x} fill="#16a34a">
          <rect x={x} y="20.5" width="5" height="4" rx="1.5" />
          <rect x={x} y="36.5" width="5" height="4" rx="1.5" />
        </g>
      ))}
      <rect x="11" y="26" width="26" height="9" rx="3" fill="#14532d" />
    </svg>
  );
}
 
const NO_ANSWER = "The booking system is not available right now. Please try again in a few minutes.";
 
// Reads the server's answer. If something is broken, the server may send a web page instead of data.
async function readAnswer(response: Response) {
  try {
    return await response.json();
  } catch {
    console.error(`The bookings address did not answer properly (error ${response.status}). Check app/api/bookings/route.ts.`);
    return { error: NO_ANSWER };
  }
}
 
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
 
// The drawing for each room name. A new room works without one and shows a plain square.
const flowers: Record<string, { background: string; drawing: ReactNode }> = {
  Orchid: {
    background: "#f3e8ff",
    drawing: (
      <>
        <path d="M28 30 Q26 44 34 54" fill="none" stroke="#5d8a4a" strokeWidth="2.4" strokeLinecap="round" />
        <Petals count={3} path="M28 28 C20 21 21 9 28 4 C35 9 36 21 28 28 Z" color="#d8a4ec" />
        <path d="M28 27 C20 12 4 13 4 23 C4 33 18 35 28 27 Z M28 27 C36 12 52 13 52 23 C52 33 38 35 28 27 Z" fill="#b565d9" />
        <path d="M28 26 C21 28 21 36 28 41 C35 36 35 28 28 26 Z" fill="#7e22a8" />
        <circle cx="28" cy="27" r="3" fill="#fde047" />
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
  Tulip: {
    background: "#fef3c7",
    drawing: (
      <>
        <path d="M28 32 V54" fill="none" stroke="#4d8b3f" strokeWidth="2.8" strokeLinecap="round" />
        <path d="M28 53 C16 51 11 42 11 34 C21 37 27 44 28 53 Z M28 53 C40 51 45 42 45 34 C35 37 29 44 28 53 Z" fill="#62a352" />
        <path d="M28 35 C16 35 13 24 15 8 C21 11 25 15 28 20 C31 15 35 11 41 8 C43 24 40 35 28 35 Z" fill="#e23b4e" />
        <path d="M28 35 C20 30 20 14 28 5 C36 14 36 30 28 35 Z" fill="#f4707c" />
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
  const [rooms, setRooms] = useState<Room[]>([]); // the room details come from the database
  const [location, setLocation] = useState(""); // room search: "" means any floor
  const [seats, setSeats] = useState(0); // room search: 0 means any size
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loadedDate, setLoadedDate] = useState(""); // the date whose bookings have arrived
  const [loadProblem, setLoadProblem] = useState("");
  const [refresh, setRefresh] = useState(0); // adding 1 loads the bookings again straight away
  const [saving, setSaving] = useState(false);
  const [bookError, setBookError] = useState(""); // why the last booking was refused
  const [popup, setPopup] = useState<{ text: string } | null>(null); // the green message after a booking is saved
  const [shownBooking, setShownBooking] = useState(""); // id of the booking whose details are open
  // My bookings: what is typed there, then the bookings found and the name that found them
  const [ownerName, setOwnerName] = useState("");
  const [mine, setMine] = useState<{ name: string; bookings: Booking[] } | null>(null);
  const [mineResult, setMineResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [mineBusy, setMineBusy] = useState(false);
  const [confirming, setConfirming] = useState(""); // id of the booking about to be cancelled
  // Remembers a drag on a day bar: the box it began on, and whether it is moving the picked time
  const drag = useRef<{ from: number; last: number; moving: boolean; offset: number; moved: boolean } | null>(null);
 
  // Keep the current time up to date, once a second
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
 
  // Close the green message by itself after a while
  useEffect(() => {
    if (!popup) return;
    const timer = setTimeout(() => setPopup(null), POPUP_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [popup]);
 
  const today = now ? formatDate(now) : "";
  const date = pickedDate ?? today; // start on today's date
 
  // Load the bookings from the database now, every few seconds, and when you come back to this tab
  useEffect(() => {
    if (!date) return;
    let current = true; // turns false when the date changes, so late answers are ignored
    async function load() {
      try {
        const response = await fetch(`/api/bookings?date=${date}`, { cache: "no-store" });
        const data = await readAnswer(response);
        if (!current) return;
        if (data.bookings) {
          setRooms(data.rooms);
          setBookings(data.bookings);
          setLoadedDate(date);
        }
        setLoadProblem(data.bookings ? "" : data.error);
      } catch {
        if (current) setLoadProblem(NO_ANSWER);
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
 
  const lastDay = lastBookingDay(now);
 
  // Offer only start times that are still to come
  const openTimes = startTimes.filter((time) => !date || toDate(date, time) > now);
  const start = openTimes.includes(pickedStart) ? pickedStart : openTimes[0] ?? OPEN;
  const end = start + duration;
 
  const timeProblem = checkTime(date, start, now);
  let problem = loadProblem || timeProblem;
  if (!problem && loadedDate !== date) problem = "Loading bookings...";
 
  if (!problem && !title.trim()) problem = "Enter a meeting title.";
  if (!problem && !bookedBy.trim()) problem = "Enter your name.";
  if (!problem && (!Number.isInteger(attendees) || attendees < 1)) problem = "Enter how many people will attend.";
 
  function isFree(roomId: string, from = start, to = end) {
    return !bookings.some(
      (b) => b.roomId === roomId && b.date === date && from < b.end && to > b.start
    );
  }
 
  // Can this stretch of the day bar be picked? It must be still to come and free.
  // Boxes after the last start time can only be the end of a meeting, not its start.
  function canPick(roomId: string, from: number, to: number) {
    return from <= LAST_START && checkTime(date, from, new Date()) === "" && isFree(roomId, from, to);
  }
 
  // Fills in the Start and Duration fields
  function pickTime(from: number, to: number) {
    setPickedStart(from);
    setDuration(to - from);
    setBookError("");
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
    setBookError("");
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
    // Pressing after the last start time picks a meeting that begins at the last start time
    drag.current = { from: Math.min(time, LAST_START), last: time, moving, offset: time - start, moved: false };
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
      const from = Math.min(Math.max(time - d.offset, OPEN), LAST_START);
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
    // A plain click: keep the chosen duration, make it reach the box clicked, or shorten it to fit the gap
    if (!canPick(roomId, d.from, d.from + STEP)) return;
    const wanted = Math.max(duration, d.last + STEP - d.from);
    let to = d.from + STEP;
    while (to - d.from < wanted && canPick(roomId, d.from, to + STEP)) to += STEP;
    pickTime(d.from, to);
  }
 
  async function book(room: Room) {
    // Check the time again at the moment of the click
    if (saving || problem || checkTime(date, start, new Date())) return;
    if (!isFree(room.id) || attendees > room.capacity) return;
    setSaving(true);
    setBookError("");
    setPopup(null);
    try {
      // The server checks everything again, then saves the booking in the database
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, bookedBy, attendees, notes, roomId: room.id, date, start, end }),
      });
      const data = await readAnswer(response);
      if (data.booking) {
        setPopup({ text: `${room.name} is booked for ${formatDay(date)}, ${formatTime(start)} to ${formatTime(end)}.` });
        setTitle("");
        setBookedBy("");
        setNotes("");
        setAttendees(1);
        // Keep the My bookings list up to date if it is open
        if (mine) findMine(mine.name);
      } else {
        setBookError(data.error);
      }
    } catch {
      setBookError("The booking system did not answer, so your booking may not be saved. Check the room's bar before trying again.");
    }
    setSaving(false);
    setRefresh((count) => count + 1);
  }
 
  // Asks the server for the bookings made with this name, on every date
  async function findMine(name: string) {
    setMineBusy(true);
    try {
      const response = await fetch(`/api/bookings?name=${encodeURIComponent(name)}`, { cache: "no-store" });
      const data = await readAnswer(response);
      if (data.bookings?.length === 0) {
        setMineResult({ ok: false, text: `No bookings found for ${name.trim()}. Check the spelling and try again.` });
      } else if (data.bookings) {
        setMine({ name, bookings: data.bookings });
        setOwnerName("");
        setMineResult(null);
      } else {
        setMineResult({ ok: false, text: data.error });
      }
    } catch {
      setMineResult({ ok: false, text: NO_ANSWER });
    }
    setMineBusy(false);
  }
 
  async function cancelBooking(booking: Booking) {
    if (!mine || mineBusy) return;
    setMineBusy(true);
    try {
      const response = await fetch(`/api/bookings?id=${booking.id}&name=${encodeURIComponent(mine.name)}`, { method: "DELETE" });
      const data = await readAnswer(response);
      if (data.cancelled || response.status === 404) {
        setMine({ ...mine, bookings: mine.bookings.filter((b) => b.id !== booking.id) });
      }
      setMineResult(data.cancelled ? { ok: true, text: `"${booking.title}" is cancelled, and the room is free again.` } : { ok: false, text: data.error });
    } catch {
      setMineResult({ ok: false, text: "The booking system did not answer, so the booking may not be cancelled. Please try again in a few minutes." });
    }
    setConfirming("");
    setMineBusy(false);
    setRefresh((count) => count + 1);
  }
 
  // The room search
  const locations = [...new Set(rooms.map((room) => room.location))].sort();
  const sizes = [...new Set(rooms.map((room) => room.capacity))].sort((a, b) => a - b);
  const foundRooms = rooms.filter((room) => (!location || room.location === location) && room.capacity >= seats);
 
  // My bookings: the next meeting first, then earlier ones with the latest first
  const hasStarted = (b: Booking) => toDate(b.date, b.start) <= now;
  const myBookings = mine ? [...mine.bookings.filter((b) => !hasStarted(b)), ...mine.bookings.filter(hasStarted).reverse()] : [];
 
  // Only today's bookings are listed, earliest first
  const todaysBookings = bookings.filter((b) => b.date === today).sort((a, b) => a.start - b.start);
 
  return (
    <main onPointerDown={() => setShownBooking("")} className="flex-1 bg-white font-sans text-stone-900 [color-scheme:light]">
      {/* The name is centred. On wide screens the date bar sits on its right, and on smaller ones below it. */}
      <header className="bg-green-950 text-white">
        <div className="mx-auto grid max-w-[100rem] items-center gap-5 px-4 py-9 sm:px-8 sm:py-11 xl:py-14 xl:grid-cols-[1fr_auto_1fr]">
          <div className="flex flex-col items-center justify-center gap-2 sm:flex-row sm:gap-3 xl:col-start-2">
            <Logo />
            <h1 className={`${nameFont.className} whitespace-nowrap ${nameSize}`}>Meeting Room Booking</h1>
          </div>
          <div className="flex items-center gap-3 justify-self-center text-sm xl:justify-self-end">
            <div className="flex items-center rounded-full bg-white p-1 text-green-950">
              <button
                type="button"
                aria-pressed={date === today}
                onClick={() => { setPickedDate(null); setBookError(""); }}
                className={`h-8 cursor-pointer rounded-full px-3 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-green-800 ${date === today ? "bg-green-800 text-white" : "bg-green-100 hover:bg-green-200"}`}
              >
                Today
              </button>
              <button type="button" aria-label="Previous date" onClick={() => changeDay(-1)} className={arrowStyle}>
                <Arrow path="M12.5 4 L6.5 10 L12.5 16" />
              </button>
              <span aria-live="polite" className="min-w-22 whitespace-nowrap text-center font-semibold">{formatDay(date || today)}</span>
              <button type="button" aria-label="Next date" onClick={() => changeDay(1)} disabled={date >= lastDay} className={arrowStyle}>
                <Arrow path="M7.5 4 L13.5 10 L7.5 16" />
              </button>
            </div>
          </div>
        </div>
      </header>
 
      <div className="mx-auto grid max-w-6xl gap-10 px-4 pt-14 pb-8 sm:px-8 lg:grid-cols-[340px_minmax(0,1fr)]">
        {/* Left side: the booking form and the colour guide. Changing any field clears the last booking error. */}
        <div className="space-y-6 self-start">
          <form onSubmit={(e) => e.preventDefault()} onChange={() => setBookError("")} className="space-y-5 rounded-2xl bg-green-50 p-5 sm:p-6">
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
          {/* The green message after a booking. It is centred above the heading, and stays at the top of the window when you scroll down. */}
          <div role="status" className="sticky top-20 z-50 h-0">
            {popup && (
              <div className="absolute bottom-1.5 left-1/2 flex w-max max-w-full -translate-x-1/2 items-center gap-3 rounded-md bg-green-700 py-1 pl-4 pr-2 text-white shadow-lg">
                <svg viewBox="0 0 20 20" className="size-5 shrink-0" aria-hidden="true">
                  <circle cx="10" cy="10" r="10" fill="#ffffff" />
                  <path d="M5.8 10.4 L8.8 13.3 L14.3 7.2" fill="none" stroke="#15803d" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <p className="font-medium">{popup.text}</p>
                <button type="button" aria-label="Close message" onClick={() => setPopup(null)} className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded hover:bg-green-800 focus-visible:outline-2 focus-visible:outline-white">
                  <Arrow path="M5 5 L15 15 M15 5 L5 15" />
                </button>
              </div>
            )}
          </div>
          <h2 className="text-2xl font-bold tracking-tight">Choose a room</h2>
          <p role="status" className={`mt-1 ${loadProblem || bookError ? "font-medium text-red-700" : "text-stone-600"}`}>
            {loadProblem || bookError || problem || `${formatDay(date)}, ${formatTime(start)} to ${formatTime(end)}, for ${people(attendees)}.`}
          </p>
 
          {date && (
            <p className="mt-1 text-sm text-stone-600">
              Click a time on any bar, or drag across it to choose how long. The last start time is {formatTime(LAST_START)}.
            </p>
          )}
 
          <div role="search" aria-label="Search rooms" className="mt-4 grid grid-cols-2 gap-3 sm:max-w-md">
            <label className={labelStyle}>
              Location
              <select value={location} onChange={(e) => setLocation(e.target.value)} className={fieldStyle}>
                <option value="">Any floor</option>
                {locations.map((place) => (
                  <option key={place} value={place}>{place}</option>
                ))}
              </select>
            </label>
            <label className={labelStyle}>
              Capacity
              <select value={seats} onChange={(e) => setSeats(Number(e.target.value))} className={fieldStyle}>
                <option value={0}>Any size</option>
                {sizes.map((size) => (
                  <option key={size} value={size}>{size} seats or more</option>
                ))}
              </select>
            </label>
          </div>
          {rooms.length > 0 && foundRooms.length === 0 && (
            <p className="mt-4 font-medium">
              No room matches that location and capacity.{" "}
              <button type="button" onClick={() => { setLocation(""); setSeats(0); }} className="cursor-pointer text-green-800 underline">Show all rooms</button>
            </p>
          )}
 
          <ul className="mt-4 divide-y divide-stone-200 border-y border-stone-200">
            {foundRooms.map((room) => {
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
                      {!fits && <p className="mt-1.5 text-sm font-medium text-red-700">Seats {room.capacity}, you entered {attendees}.</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => book(room)}
                      disabled={saving || problem !== "" || !free || !fits}
                      className="min-h-11 max-w-32 shrink-0 cursor-pointer rounded-lg bg-green-800 px-5 leading-tight sm:max-w-none font-semibold text-white outline-offset-2 hover:bg-green-900 focus-visible:outline-2 focus-visible:outline-green-800 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-500"
                    >
                      {!free ? "Slot has been booked" : "Book"}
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
                          const past = checkTime(date, Math.min(time, LAST_START), now) !== "";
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
                            className={`absolute ${i % 3 === 0 || time === DAY_END ? "" : "hidden sm:block"} ${time === OPEN ? "" : time === DAY_END ? "-translate-x-full" : "-translate-x-1/2"}`}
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
 
          <h2 className="mt-12 text-2xl font-bold tracking-tight">My bookings</h2>
          {!mine && (
            <form onSubmit={(e) => { e.preventDefault(); if (!mineBusy) findMine(ownerName); }}>
              <p className="mt-1 text-stone-600">Enter the name you booked with to see your bookings on every date, or to cancel one.</p>
              <div className="mt-4 flex flex-wrap items-end gap-3">
                <label className={`${labelStyle} min-w-0 flex-1 basis-40`}>
                  Name you booked with
                  <input autoComplete="off" maxLength={100} value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className={fieldStyle} />
                </label>
                <button type="submit" disabled={mineBusy || !ownerName.trim()} className="h-11 cursor-pointer rounded-lg bg-green-800 px-5 font-semibold text-white outline-offset-2 hover:bg-green-900 focus-visible:outline-2 focus-visible:outline-green-800 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-500">
                  Show my bookings
                </button>
              </div>
            </form>
          )}
          {mine && (
            <p className="mt-1 text-stone-600">
              {myBookings.length === 0 ? "No bookings left" : "All bookings"} for {mine.name.trim()}.{" "}
              <button type="button" onClick={() => { setMine(null); setMineResult(null); setConfirming(""); }} className="cursor-pointer text-green-800 underline">Hide my bookings</button>
            </p>
          )}
          <p role="status" className={`mt-2 font-medium ${mineResult?.ok ? "text-green-800" : "text-red-700"}`}>{mineResult?.text}</p>
          <ul className="mt-4 space-y-3">
            {myBookings.map((b) => {
              const room = rooms.find((r) => r.id === b.roomId);
              return (
                <li key={b.id} className="flex flex-wrap items-center gap-4 rounded-xl border border-stone-200 p-4">
                  <RoomPicture name={room?.name ?? ""} />
                  <div className="min-w-0 flex-1 basis-48 wrap-anywhere">
                    <h3 className="font-semibold">{b.title}</h3>
                    <p className="text-sm text-stone-600">
                      {room?.name}, {formatDay(b.date)}, {formatTime(b.start)} to {formatTime(b.end)}, for {people(b.attendees)}
                    </p>
                    {b.notes && <p className="mt-1 text-sm">Notes: {b.notes}</p>}
                  </div>
                  {hasStarted(b) ? (
                    <p className="text-sm text-stone-500">{toDate(b.date, b.end) <= now ? "Finished" : "In progress"}</p>
                  ) : confirming === b.id ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <button type="button" disabled={mineBusy} onClick={() => cancelBooking(b)} className="h-11 cursor-pointer rounded-lg bg-red-700 px-4 font-semibold text-white outline-offset-2 hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-red-700 disabled:opacity-50">
                        Yes, cancel it
                      </button>
                      <button type="button" onClick={() => setConfirming("")} className="h-11 cursor-pointer rounded-lg border border-stone-300 px-4 font-semibold hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-green-800">
                        Keep it
                      </button>
                    </div>
                  ) : (
                    <button type="button" onClick={() => { setConfirming(b.id); setMineResult(null); }} className="h-11 cursor-pointer rounded-lg border border-red-700 px-4 font-semibold text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-red-700">
                      Cancel booking
                    </button>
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
 