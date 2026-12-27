import type { Rule, TimeSlot } from './types.ts';

export const overlaps = (a: TimeSlot, b: TimeSlot) => a.startsAt < b.endsAt && b.startsAt < a.endsAt;

export const noOverlap: Rule = ({ shift, schedule }) =>
  schedule.some((other) => overlaps(shift, other)) ? 'You already have a shift at that time.' : null;
