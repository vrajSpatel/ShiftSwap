import { DateTime } from 'luxon';
import { useLiveData } from './api';
import { formatDay, formatHours } from './format';
import type { AuditEntry } from './types';

const labels: Record<string, string> = {
  status: 'Status',
  owner: 'Working it',
  claimedBy: 'Claimed by',
  weeklyHoursCap: 'Weekly hours',
  minRestHours: 'Rest hours',
  autoApprove: 'Auto-approve',
};

function show(value: unknown) {
  if (typeof value === 'boolean') return value ? 'on' : 'off';
  const text = String(value ?? 'none');
  return text === text.toUpperCase() ? text.toLowerCase() : text;
}

export function AuditLog() {
  const { data: entries, error } = useLiveData<AuditEntry[]>('/manager/audit');

  if (error) return <p role="alert">{error}</p>;
  if (!entries) return <p className="text-muted">Loading the log...</p>;
  if (entries.length === 0) return <p className="text-muted">Nothing has happened yet.</p>;

  return (
    <ol className="divide-y divide-line rounded-xl border border-line bg-white px-4">
      {entries.map(({ id, actor, action, shift, location, before, after, createdAt }) => (
        <li key={id} className="py-3">
          <p>
            <strong>{actor.name}</strong> {action}
            {shift && ` ${formatDay(shift.startsAt, location.timezone)}, ${formatHours(shift, location.timezone)}`}
          </p>
          <ul className="text-sm text-muted">
            {Object.keys(after)
              .filter((key) => after[key] !== before[key] && after[key] !== null)
              .map((key) => (
                <li key={key}>
                  {labels[key]}: {key in before && `${show(before[key])} → `}
                  {show(after[key])}
                </li>
              ))}
          </ul>
          <time dateTime={createdAt} className="text-xs text-muted">
            {DateTime.fromISO(createdAt, { zone: location.timezone }).toFormat("d LLL 'at' h:mm a")}
          </time>
        </li>
      ))}
    </ol>
  );
}
