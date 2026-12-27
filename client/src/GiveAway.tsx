import { type FormEvent, useState } from 'react';
import { api } from './api';
import type { MyShift, Notify } from './types';

interface Props {
  shift: MyShift;
  notify: Notify;
  reload: () => void;
}

export function GiveAway({ shift, notify, reload }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [now] = useState(Date.now);
  const [trade] = shift.trades;

  async function send(path: string, body?: object) {
    setBusy(true);
    try {
      await api(path, 'POST', body);
      setIsOpen(false);
    } catch (err) {
      notify((err as Error).message);
    }
    setBusy(false);
    reload();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    send(`/shifts/${shift.id}/trade`, Object.fromEntries(new FormData(event.currentTarget)));
  }

  if (trade?.status === 'PENDING') return <p className="font-medium">Claimed. Waiting for your manager.</p>;

  if (trade) {
    return (
      <div className="flex items-center justify-between gap-3">
        <p className="font-medium">Up for trade</p>
        <button className="button-plain" disabled={busy} onClick={() => send(`/trades/${trade.id}/withdraw`)}>
          Take it back
        </button>
      </div>
    );
  }

  if (Date.parse(shift.startsAt) <= now) return null;

  if (!isOpen) {
    return (
      <button className="button-plain" onClick={() => setIsOpen(true)}>
        Give away
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <label className="block space-y-1">
        <span className="text-sm font-medium">Note for coworkers (optional)</span>
        <input name="note" maxLength={200} className="field" autoFocus />
      </label>
      <div className="flex gap-2">
        <button className="button" disabled={busy}>
          Post shift
        </button>
        <button type="button" className="button-plain" onClick={() => setIsOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}
