import type { Location, Shift } from './generated/client.ts';

const stamp = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, '');
const escape = (text: string) => text.replace(/[\\;,]/g, '\\$&');

export function toCalendar(shifts: (Shift & { location: Location })[]) {
  const events = shifts.flatMap((shift) => [
    'BEGIN:VEVENT',
    `UID:shift-${shift.id}@shiftswap`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(shift.startsAt)}`,
    `DTEND:${stamp(shift.endsAt)}`,
    `SUMMARY:${escape(`${shift.role.toLowerCase().replace('_', ' ')} at ${shift.location.name}`)}`,
    `LOCATION:${escape(shift.location.name)}`,
    'END:VEVENT',
  ]);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ShiftSwap//EN', ...events, 'END:VCALENDAR', ''].join('\r\n');
}
