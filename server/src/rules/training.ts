import type { Rule } from './types.ts';

export const trainedForRole: Rule = ({ shift, trainedFor }) =>
  trainedFor.includes(shift.role)
    ? null
    : `You aren't trained for ${shift.role.toLowerCase().replace('_', ' ')} shifts.`;
