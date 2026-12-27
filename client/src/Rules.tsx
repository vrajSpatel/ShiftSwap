import { type FormEvent, useState } from 'react';
import { api, useLiveData } from './api';
import type { Location, Notify, User } from './types';

export function Rules({ notify }: { notify: Notify }) {
  const { data: user, error } = useLiveData<User>('/auth/me');

  if (error) return <p role="alert">{error}</p>;
  if (!user) return <p className="text-muted">Loading rules...</p>;
  return (
    <div className="space-y-4">
      {user.locations.map((location) => (
        <LocationRules key={location.id} location={location} notify={notify} />
      ))}
    </div>
  );
}

function LocationRules({ location, notify }: { location: Location; notify: Notify }) {
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    try {
      await api(`/manager/locations/${location.id}`, 'PUT', {
        weeklyHoursCap: Number(form.get('weeklyHoursCap')),
        minRestHours: Number(form.get('minRestHours')),
        autoApprove: form.has('autoApprove'),
      });
      notify('Rules saved.');
    } catch (err) {
      notify((err as Error).message);
    }
    setBusy(false);
  }

  return (
    <form onSubmit={save} className="space-y-5 rounded-xl border border-line bg-white p-4">
      <h2 className="text-lg font-semibold">{location.name}</h2>
      <label className="flex items-center justify-between gap-4">
        <span>Most hours a person can work in a week</span>
        <span className="w-20 shrink-0">
          <input
            name="weeklyHoursCap"
            type="number"
            min={1}
            max={80}
            required
            defaultValue={location.weeklyHoursCap}
            className="field"
          />
        </span>
      </label>
      <label className="flex items-center justify-between gap-4">
        <span>Hours of rest needed between two shifts</span>
        <span className="w-20 shrink-0">
          <input
            name="minRestHours"
            type="number"
            min={0}
            max={24}
            required
            defaultValue={location.minRestHours}
            className="field"
          />
        </span>
      </label>
      <label className="flex min-h-11 items-center justify-between gap-4">
        <span>Approve trades automatically when every rule passes</span>
        <input name="autoApprove" type="checkbox" defaultChecked={location.autoApprove} className="size-6 accent-ink" />
      </label>
      <button className="button" disabled={busy}>
        Save rules
      </button>
    </form>
  );
}
