// The booking rules. The page and the server both use this file,
// so a rule changed here changes in both places.
 
export type Room = {
  id: string;
  name: string;
  location: string;
  capacity: number;
  facilities: string[];
};
 
export type Booking = {
  id: string;
  title: string;
  bookedBy: string;
  attendees: number;
  notes: string;
  roomId: string;
  date: string; // like 2026-12-22
  start: number; // minutes after midnight
  end: number;
};
 
// Office rules: change these to match your office
export const OFFICE_DAYS = [1, 2, 3, 4, 5]; // 0 = Sunday, 1 = Monday
export const OPEN = 9 * 60; // 09:00
export const LAST_START = 18 * 60; // 18:00, the latest a meeting can start
export const DURATIONS = [30, 60, 90, 120];
export const STEP = 30; // each box on the day bar is this many minutes
export const DAY_END = LAST_START + Math.max(...DURATIONS); // 20:00, the latest a meeting can end
 
export const startTimes: number[] = [];
for (let time = OPEN; time <= LAST_START; time += STEP) {
  startTimes.push(time);
}
 
export function formatTime(minutes: number) {
  const hours = String(Math.floor(minutes / 60)).padStart(2, "0");
  const mins = String(minutes % 60).padStart(2, "0");
  return `${hours}:${mins}`;
}
 
// Turns a Date into text like 2026-12-22, using the time on this computer
export function formatDate(day: Date) {
  const month = String(day.getMonth() + 1).padStart(2, "0");
  const date = String(day.getDate()).padStart(2, "0");
  return `${day.getFullYear()}-${month}-${date}`;
}
 
export function toDate(date: string, minutes: number) {
  return new Date(`${date}T${formatTime(minutes)}`);
}
 
// The furthest date that can be booked: the same day next year
export function lastBookingDay(now: Date) {
  return formatDate(new Date(now.getFullYear() + 1, now.getMonth(), now.getDate()));
}
 
// Returns the problem with the chosen time, or "" if it is fine
export function checkTime(date: string, start: number, now: Date) {
  if (!date) return "Choose a date to see which rooms are free.";
  if (date < formatDate(now)) return "Past dates are for viewing only. Choose today or a later date to book.";
  if (date > lastBookingDay(now)) return "You can only book up to 1 year ahead.";
  if (!OFFICE_DAYS.includes(toDate(date, OPEN).getDay())) return "Weekends cannot be selected. Choose a day from Monday to Friday.";
  if (toDate(date, LAST_START) <= now) return "No start times are left today. Choose another date.";
  if (toDate(date, start) <= now) return "That time has already passed.";
  return "";
}
 