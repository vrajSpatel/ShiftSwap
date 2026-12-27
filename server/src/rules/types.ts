import type { ShiftRole } from '../generated/enums.ts';

export interface TimeSlot {
  startsAt: Date;
  endsAt: Date;
}

export interface RuleInput {
  shift: TimeSlot & { role: ShiftRole };
  schedule: TimeSlot[];
  trainedFor: ShiftRole[];
  weeklyHoursCap: number;
  minRestHours: number;
  timezone: string;
}

// Returns a message for the worker when the rule is broken, otherwise null.
export type Rule = (input: RuleInput) => string | null;
