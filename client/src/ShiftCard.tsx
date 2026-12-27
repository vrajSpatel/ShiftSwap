import type { ReactNode } from 'react';
import { formatDay, formatHours, roleColors, roleNames } from './format';
import type { Shift } from './types';

export function ShiftCard({ shift, children }: { shift: Shift; children?: ReactNode }) {
  const { timezone, name } = shift.location;
  return (
    <article className="flex overflow-hidden rounded-xl border border-line bg-white">
      <div className={`w-2 shrink-0 ${roleColors[shift.role]}`} />
      <div className="min-w-0 grow space-y-3 p-4">
        <div>
          <h3 className="text-lg font-semibold">
            {formatDay(shift.startsAt, timezone)}, {formatHours(shift, timezone)}
          </h3>
          <p className="text-muted">
            {roleNames[shift.role]} at {name}
          </p>
        </div>
        {children}
      </div>
    </article>
  );
}
