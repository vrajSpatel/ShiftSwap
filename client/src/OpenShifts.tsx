import { useState } from 'react';
import { api, useLiveData } from './api';
import { ShiftCard } from './ShiftCard';
import type { Notify, Trade, User } from './types';

export function OpenShifts({ user, notify }: { user: User; notify: Notify }) {
  const { data: trades, error, reload } = useLiveData<Trade[]>('/trades');
  const [busy, setBusy] = useState(false);

  async function claim(id: number) {
    setBusy(true);
    try {
      const { status } = await api<{ status: string }>(`/trades/${id}/claim`, 'POST');
      notify(status === 'APPROVED' ? 'The shift is yours.' : 'Claimed. Your manager has to approve it.');
    } catch (err) {
      notify((err as Error).message);
    }
    setBusy(false);
    reload();
  }

  if (error) return <p role="alert">{error}</p>;
  if (!trades) return <p className="text-muted">Loading open shifts...</p>;

  const isMine = (trade: Trade) => [trade.postedBy.id, trade.claimedBy?.id].includes(user.id);
  const open = trades.filter((trade) => !isMine(trade));
  const mine = trades.filter(isMine);

  return (
    <div className="space-y-3">
      {open.length === 0 && <p className="text-muted">Nobody is giving away a shift right now.</p>}
      {open.map((trade) => (
        <ShiftCard key={trade.id} shift={trade.shift}>
          <p>
            From {trade.postedBy.name}
            {trade.note && <span className="text-muted">: {trade.note}</span>}
          </p>
          {trade.problems.length > 0 ? (
            <ul className="space-y-1 text-sm text-stop">
              {trade.problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          ) : (
            <button className="button" disabled={busy} onClick={() => claim(trade.id)}>
              Claim shift
            </button>
          )}
        </ShiftCard>
      ))}

      {mine.length > 0 && <h2 className="pt-4 text-lg font-semibold">Your trades</h2>}
      {mine.map((trade) => (
        <ShiftCard key={trade.id} shift={trade.shift}>
          <p className="font-medium">
            {trade.claimedBy?.id === user.id && `You're taking this from ${trade.postedBy.name}. Waiting for approval.`}
            {trade.postedBy.id === user.id &&
              (trade.claimedBy
                ? `${trade.claimedBy.name} claimed this. Waiting for approval.`
                : 'Nobody has claimed this yet.')}
          </p>
        </ShiftCard>
      ))}
    </div>
  );
}
