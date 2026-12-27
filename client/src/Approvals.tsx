import { useState } from 'react';
import { api, useLiveData } from './api';
import { ShiftCard } from './ShiftCard';
import type { Notify, Trade } from './types';

export function Approvals({ notify }: { notify: Notify }) {
  const { data: trades, error, reload } = useLiveData<Trade[]>('/manager/trades');
  const [busy, setBusy] = useState(false);

  async function decide(id: number, decision: 'approve' | 'reject') {
    setBusy(true);
    try {
      await api(`/manager/trades/${id}/${decision}`, 'POST');
      notify(decision === 'approve' ? 'Trade approved.' : 'Trade rejected.');
    } catch (err) {
      notify((err as Error).message);
    }
    setBusy(false);
    reload();
  }

  if (error) return <p role="alert">{error}</p>;
  if (!trades) return <p className="text-muted">Loading trades...</p>;
  if (trades.length === 0) return <p className="text-muted">No trades are waiting for you.</p>;

  return (
    <div className="space-y-3">
      {trades.map((trade) => (
        <ShiftCard key={trade.id} shift={trade.shift}>
          <p>
            <strong>{trade.claimedBy?.name}</strong> takes over from <strong>{trade.postedBy.name}</strong>
            {trade.note && <span className="text-muted">: {trade.note}</span>}
          </p>
          <div className="flex gap-2">
            <button className="button" disabled={busy} onClick={() => decide(trade.id, 'approve')}>
              Approve
            </button>
            <button className="button-plain" disabled={busy} onClick={() => decide(trade.id, 'reject')}>
              Reject
            </button>
          </div>
        </ShiftCard>
      ))}
    </div>
  );
}
