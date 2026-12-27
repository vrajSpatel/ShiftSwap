import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';
import { checkRules } from '../src/rules/index.ts';
import { noOverlap } from '../src/rules/overlap.ts';
import { restGap } from '../src/rules/restGap.ts';
import { trainedForRole } from '../src/rules/training.ts';
import type { RuleInput, TimeSlot } from '../src/rules/types.ts';
import { weeklyHours } from '../src/rules/weeklyHours.ts';

const timezone = 'America/Halifax';
const at = (time: string) => DateTime.fromISO(time, { zone: timezone }).toJSDate();
const slot = (start: string, end: string): TimeSlot => ({ startsAt: at(start), endsAt: at(end) });

const input = (shift: TimeSlot, schedule: TimeSlot[] = [], rest: Partial<RuleInput> = {}): RuleInput => ({
  shift: { ...shift, role: 'CASHIER' },
  schedule,
  trainedFor: ['CASHIER'],
  weeklyHoursCap: 40,
  minRestHours: 8,
  timezone,
  ...rest,
});

describe('noOverlap', () => {
  const shift = slot('2026-06-10T09:00', '2026-06-10T17:00');

  it.each([
    ['starts during the shift', slot('2026-06-10T16:59', '2026-06-10T22:00')],
    ['ends during the shift', slot('2026-06-10T05:00', '2026-06-10T09:01')],
    ['sits inside the shift', slot('2026-06-10T11:00', '2026-06-10T12:00')],
    ['covers the whole shift', slot('2026-06-10T08:00', '2026-06-10T18:00')],
    ['is at the same time', shift],
  ])('blocks when another shift %s', (_name, other) => {
    expect(noOverlap(input(shift, [other]))).toMatch(/already have a shift/);
  });

  it('allows a shift that starts exactly when another ends', () => {
    expect(noOverlap(input(shift, [slot('2026-06-10T01:00', '2026-06-10T09:00')]))).toBeNull();
    expect(noOverlap(input(shift, [slot('2026-06-10T17:00', '2026-06-10T21:00')]))).toBeNull();
  });
});

describe('restGap', () => {
  const morning = slot('2026-06-11T07:00', '2026-06-11T15:00');

  it('blocks a close followed by an open', () => {
    const close = slot('2026-06-10T16:00', '2026-06-10T23:30');
    expect(restGap(input(morning, [close]))).toBe(
      'Only 7.5h of rest next to another shift. You need at least 8h.',
    );
  });

  it('checks the shift after as well as the one before', () => {
    const close = slot('2026-06-10T16:00', '2026-06-10T23:30');
    expect(restGap(input(close, [morning]))).toMatch(/7.5h of rest/);
  });

  it('allows a gap of exactly the minimum', () => {
    expect(restGap(input(morning, [slot('2026-06-10T15:00', '2026-06-10T23:00')]))).toBeNull();
  });

  it('allows back-to-back shifts only when no rest is required', () => {
    const evening = slot('2026-06-11T15:00', '2026-06-11T20:00');
    expect(restGap(input(morning, [evening]))).toMatch(/Only 0h/);
    expect(restGap(input(morning, [evening], { minRestHours: 0 }))).toBeNull();
  });

  it('counts real hours when the clocks go forward', () => {
    // 11 PM to 7 AM looks like 8 hours, but 2 AM to 3 AM on 8 March 2026 doesn't exist.
    const close = slot('2026-03-07T15:00', '2026-03-07T23:00');
    const open = slot('2026-03-08T07:00', '2026-03-08T15:00');
    expect(restGap(input(open, [close]))).toMatch(/Only 7h/);
  });

  it('counts real hours when the clocks go back', () => {
    const close = slot('2026-10-31T16:00', '2026-11-01T00:00');
    const open = slot('2026-11-01T07:00', '2026-11-01T15:00');
    expect(restGap(input(open, [close]))).toBeNull();
  });
});

describe('weeklyHours', () => {
  const workdays = (dates: string[]) => dates.map((date) => slot(`${date}T09:00`, `${date}T17:00`));

  it('allows reaching the cap exactly and blocks going past it', () => {
    const schedule = workdays(['2026-06-08', '2026-06-09', '2026-06-10', '2026-06-11']);
    expect(weeklyHours(input(slot('2026-06-12T09:00', '2026-06-12T17:00'), schedule))).toBeNull();
    expect(weeklyHours(input(slot('2026-06-12T09:00', '2026-06-12T17:30'), schedule))).toBe(
      'This would put you at 40.5h for the week. The limit is 40h.',
    );
  });

  it('uses the cap set by the manager', () => {
    const shift = slot('2026-06-12T09:00', '2026-06-12T17:00');
    expect(weeklyHours(input(shift, [], { weeklyHoursCap: 7 }))).toMatch(/limit is 7h/);
  });

  it('adds up a week that crosses into a new month', () => {
    const schedule = workdays(['2026-06-29', '2026-06-30', '2026-07-01', '2026-07-02', '2026-07-03']);
    expect(weeklyHours(input(slot('2026-07-04T09:00', '2026-07-04T13:00'), schedule))).toMatch(/44h/);
  });

  it('ignores hours from other weeks', () => {
    const schedule = workdays(['2026-06-01', '2026-06-02', '2026-06-03', '2026-06-04', '2026-06-05']);
    expect(weeklyHours(input(slot('2026-06-08T09:00', '2026-06-08T17:00'), schedule))).toBeNull();
  });

  it('splits a Sunday night shift between two weeks', () => {
    const nextWeek = workdays(['2026-06-16', '2026-06-17', '2026-06-18', '2026-06-19']);
    const sundayNight = slot('2026-06-14T22:00', '2026-06-15T06:00');
    expect(weeklyHours(input(sundayNight, nextWeek))).toBeNull();
    expect(weeklyHours(input(sundayNight, nextWeek, { weeklyHoursCap: 37 }))).toMatch(/38h/);
  });

  it('counts the extra hour when the clocks go back overnight', () => {
    const overnight = slot('2026-10-31T23:00', '2026-11-01T07:00');
    expect(weeklyHours(input(overnight, [], { weeklyHoursCap: 8 }))).toMatch(/9h/);
  });

  it('counts one hour less when the clocks go forward overnight', () => {
    const overnight = slot('2026-03-07T23:00', '2026-03-08T07:00');
    expect(weeklyHours(input(overnight, [], { weeklyHoursCap: 7 }))).toBeNull();
  });
});

describe('trainedForRole', () => {
  const shift = slot('2026-06-10T09:00', '2026-06-10T17:00');

  it('blocks a role the worker is not trained for', () => {
    expect(trainedForRole(input(shift, [], { trainedFor: ['FRONT_DESK'] }))).toBe(
      "You aren't trained for cashier shifts.",
    );
  });

  it('allows a role they are trained for', () => {
    expect(trainedForRole(input(shift, [], { trainedFor: ['FRONT_DESK', 'CASHIER'] }))).toBeNull();
  });
});

describe('checkRules', () => {
  it('reports every broken rule at once', () => {
    const shift = slot('2026-06-10T09:00', '2026-06-10T17:00');
    expect(checkRules(input(shift, [shift], { trainedFor: [], weeklyHoursCap: 10 }))).toHaveLength(3);
  });

  it('reports nothing for a clean shift', () => {
    expect(checkRules(input(slot('2026-06-10T09:00', '2026-06-10T17:00')))).toEqual([]);
  });
});
