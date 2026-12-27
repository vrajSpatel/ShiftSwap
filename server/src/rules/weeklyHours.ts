import { DateTime, Interval } from 'luxon';
import type { Rule, TimeSlot } from './types.ts';

// Weeks run Monday to Sunday in the location's own timezone. A shift that runs past
// midnight on Sunday counts towards both weeks, split at midnight.
export const weeklyHours: Rule = ({ shift, schedule, weeklyHoursCap, timezone }) => {
  const toInterval = (slot: TimeSlot) => Interval.fromDateTimes(slot.startsAt, slot.endsAt);

  let weekStart = DateTime.fromJSDate(shift.startsAt, { zone: timezone }).startOf('week');
  while (weekStart.toJSDate() < shift.endsAt) {
    const week = Interval.fromDateTimes(weekStart, weekStart.plus({ weeks: 1 }));
    const hours = [shift, ...schedule].reduce(
      (sum, slot) => sum + (week.intersection(toInterval(slot))?.length('hours') ?? 0),
      0,
    );
    if (hours > weeklyHoursCap) {
      return `This would put you at ${+hours.toFixed(1)}h for the week. The limit is ${weeklyHoursCap}h.`;
    }
    weekStart = weekStart.plus({ weeks: 1 });
  }
  return null;
};
