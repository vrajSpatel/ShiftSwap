import { noOverlap } from './overlap.ts';
import { restGap } from './restGap.ts';
import { trainedForRole } from './training.ts';
import type { RuleInput } from './types.ts';
import { weeklyHours } from './weeklyHours.ts';

const rules = [trainedForRole, noOverlap, restGap, weeklyHours];

export const checkRules = (input: RuleInput) =>
  rules.map((rule) => rule(input)).filter((problem) => problem !== null);
