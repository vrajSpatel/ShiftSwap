import { DateTime } from 'luxon';
import { useState } from 'react';
import { useLiveData } from './api';
import { formatDay, formatHours, roleColors, roleNames } from './format';
import { GiveAway } from './GiveAway';
import { ShiftCard } from './ShiftCard';
import type { MyShift, Notify, User } from './types';

export function Schedule({ user, notify }: { user: User; notify: Notify }) {
  const { data: shifts, error, reload } = useLiveData<MyShift[]>('/shifts');
  const [view, setView] = useState<'Week' | 'List'>('Week');

  if (error) return <p role="alert">{error}</p>;
  if (!shifts) return <p className="text-muted">Loading your shifts...</p>;

  const upcoming = shifts.filter((shift) => DateTime.fromISO(shift.endsAt) > DateTime.now());

  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <div className="flex rounded-lg border border-line bg-white p-1">
          {(['Week', 'List'] as const).map((name) => (
            <button
              key={name}
              aria-pressed={view === name}
              onClick={() => setView(name)}
              className="min-h-9 cursor-pointer rounded-md px-4 font-semibold text-muted aria-pressed:bg-ink aria-pressed:text-white"
            >
              {name}
            </button>
          ))}
        </div>
        <a href="/api/shifts/calendar.ics" download className="font-semibold underline">
          Add to calendar
        </a>
      </div>

      {view === 'Week' ? (
        <Week shifts={shifts} timezone={user.locations[0].timezone} notify={notify} reload={reload} />
      ) : (
        <div className="space-y-3">
          {upcoming.length === 0 && <p className="text-muted">You have no upcoming shifts.</p>}
          {upcoming.map((shift) => (
            <ShiftCard key={shift.id} shift={shift}>
              <GiveAway shift={shift} notify={notify} reload={reload} />
            </ShiftCard>
          ))}
        </div>
      )}
    </>
  );
}

interface WeekProps {
  shifts: MyShift[];
  timezone: string;
  notify: Notify;
  reload: () => void;
}

function Week({ shifts, timezone, notify, reload }: WeekProps) {
  const [weekStart, setWeekStart] = useState(() => DateTime.now().setZone(timezone).startOf('week'));
  const [selectedId, setSelectedId] = useState<number>();
  const selected = shifts.find((shift) => shift.id === selectedId);

  function changeWeek(weeks: number) {
    setWeekStart(weekStart.plus({ weeks }));
    setSelectedId(undefined);
  }

  return (
    <>
      <div className="mb-3 flex items-center justify-between">
        <button className="button-plain" aria-label="Previous week" onClick={() => changeWeek(-1)}>
          ←
        </button>
        <h2 className="font-semibold">
          {weekStart.toFormat('d LLL')} to {weekStart.plus({ days: 6 }).toFormat('d LLL')}
        </h2>
        <button className="button-plain" aria-label="Next week" onClick={() => changeWeek(1)}>
          →
        </button>
      </div>

      <div className="mb-4 rounded-xl border border-line bg-white px-3 pb-1">
        <div className="ml-14 flex justify-between py-2 text-xs text-muted" aria-hidden>
          <span>12 AM</span>
          <span>6 AM</span>
          <span>Noon</span>
          <span>6 PM</span>
          <span>12 AM</span>
        </div>
        {[0, 1, 2, 3, 4, 5, 6].map((offset) => {
          const day = weekStart.plus({ days: offset });
          return (
            <div key={offset} className="flex items-center border-t border-line py-1.5">
              <p className={`w-14 shrink-0 text-sm ${day.hasSame(DateTime.now(), 'day') ? 'font-bold' : 'text-muted'}`}>
                {day.toFormat('ccc d')}
              </p>
              <DayTrack day={day} shifts={shifts} selectedId={selectedId} onSelect={setSelectedId} />
            </div>
          );
        })}
      </div>

      {selected ? (
        <ShiftCard key={selected.id} shift={selected}>
          <GiveAway shift={selected} notify={notify} reload={reload} />
        </ShiftCard>
      ) : (
        <p className="text-muted">Pick a shift to see its details or give it away.</p>
      )}
    </>
  );
}

interface DayTrackProps {
  day: DateTime;
  shifts: MyShift[];
  selectedId?: number;
  onSelect: (id: number) => void;
}

function DayTrack({ day, shifts, selectedId, onSelect }: DayTrackProps) {
  const dayStart = day.toMillis();
  const dayEnd = day.plus({ days: 1 }).toMillis();
  const toPercent = (time: number) => ((time - dayStart) / (dayEnd - dayStart)) * 100;

  return (
    <div className="relative h-9 grow rounded-md bg-page">
      {shifts.map((shift) => {
        // An overnight shift shows up on both days, cut at midnight.
        const start = Math.max(Date.parse(shift.startsAt), dayStart);
        const end = Math.min(Date.parse(shift.endsAt), dayEnd);
        if (start >= end) return null;

        const { timezone } = shift.location;
        const hours = formatHours(shift, timezone);
        return (
          <button
            key={shift.id}
            aria-label={`${formatDay(shift.startsAt, timezone)}, ${hours}, ${roleNames[shift.role]}`}
            aria-pressed={shift.id === selectedId}
            onClick={() => onSelect(shift.id)}
            style={{ left: `${toPercent(start)}%`, width: `${toPercent(end) - toPercent(start)}%` }}
            className={`absolute inset-y-0 cursor-pointer overflow-hidden rounded-md text-xs font-semibold whitespace-nowrap aria-pressed:outline-3 aria-pressed:outline-ink ${roleColors[shift.role]} ${shift.trades.length ? 'striped' : ''}`}
          >
            {end - start > 4 * 60 * 60 * 1000 && hours}
          </button>
        );
      })}
    </div>
  );
}
