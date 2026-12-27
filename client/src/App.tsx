import { useCallback, useEffect, useState } from 'react';
import { api, socket } from './api';
import { Approvals } from './Approvals';
import { AuditLog } from './AuditLog';
import { Login } from './Login';
import { OpenShifts } from './OpenShifts';
import { Rules } from './Rules';
import { Schedule } from './Schedule';
import type { User } from './types';

const tabs = {
  WORKER: { Schedule, 'Open shifts': OpenShifts },
  MANAGER: { Approvals, Rules, 'Audit log': AuditLog },
};

export function App() {
  const [user, setUser] = useState<User | null>();

  useEffect(() => {
    api<User>('/auth/me').then(setUser, () => setUser(null));
  }, []);

  if (user === undefined) return null;
  if (user === null) return <Login onSignIn={async () => setUser(await api<User>('/auth/me'))} />;
  return <Home user={user} onSignOut={() => setUser(null)} />;
}

function Home({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const screens = Object.entries(tabs[user.role]);
  const [tab, setTab] = useState(screens[0][0]);
  const [notices, setNotices] = useState<{ id: number; message: string }[]>([]);
  const Screen = screens.find(([name]) => name === tab)![1];

  const notify = useCallback((message: string) => {
    const id = Math.random();
    setNotices((current) => [...current, { id, message }]);
    setTimeout(() => setNotices((current) => current.filter((notice) => notice.id !== id)), 6000);
  }, []);

  useEffect(() => {
    socket.on('notice', notify);
    socket.connect();
    return () => {
      socket.off('notice', notify);
      socket.disconnect();
    };
  }, [notify]);

  async function signOut() {
    try {
      await api('/auth/logout', 'POST');
      onSignOut();
    } catch (err) {
      notify((err as Error).message);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 pb-28 sm:pb-12">
      <header className="flex items-center justify-between py-4">
        <div>
          <p className="font-bold">ShiftSwap</p>
          <p className="text-sm text-muted">
            {user.name}, {user.locations.map(({ name }) => name).join(' and ')}
          </p>
        </div>
        <button className="min-h-11 shrink-0 cursor-pointer pl-4 text-sm font-semibold underline" onClick={signOut}>
          Sign out
        </button>
      </header>

      <nav className="fixed inset-x-0 bottom-0 z-10 flex border-t border-line bg-white pb-[env(safe-area-inset-bottom)] sm:static sm:mb-6 sm:gap-6 sm:border-t-0 sm:border-b sm:bg-transparent">
        {screens.map(([name]) => (
          <button
            key={name}
            aria-current={name === tab ? 'page' : undefined}
            onClick={() => setTab(name)}
            className="min-h-14 grow cursor-pointer border-t-3 border-transparent font-semibold text-muted aria-[current]:border-ink aria-[current]:text-ink sm:min-h-11 sm:grow-0 sm:border-t-0 sm:border-b-3"
          >
            {name}
          </button>
        ))}
      </nav>

      <main>
        <h1 className="mb-4 text-2xl font-bold tracking-tight">{tab}</h1>
        <Screen user={user} notify={notify} />
      </main>

      <div role="status" className="fixed inset-x-4 bottom-20 z-20 mx-auto max-w-md space-y-2 sm:bottom-6">
        {notices.map(({ id, message }) => (
          <p key={id} className="rounded-lg bg-ink px-4 py-3 text-white shadow-lg">
            {message}
          </p>
        ))}
      </div>
    </div>
  );
}
