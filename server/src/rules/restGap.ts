import { overlaps } from './overlap.ts';
import type { Rule } from './types.ts';

const HOUR = 60 * 60 * 1000;

export const restGap: Rule = ({ shift, schedule, minRestHours }) => {
  for (const other of schedule) {
    if (overlaps(shift, other)) continue;

    const gap =
      other.endsAt <= shift.startsAt
        ? shift.startsAt.getTime() - other.endsAt.getTime()
        : other.startsAt.getTime() - shift.endsAt.getTime();

    if (gap < minRestHours * HOUR) {
      return `Only ${+(gap / HOUR).toFixed(1)}h of rest next to another shift. You need at least ${minRestHours}h.`;
    }
  }
  return null;
};
