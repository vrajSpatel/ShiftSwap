import { type FormEvent, useState } from 'react';
import { api } from './api';

export function Login({ onSignIn }: { onSignIn: () => Promise<void> }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    try {
      await api('/auth/login', 'POST', Object.fromEntries(form));
      await onSignIn();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-8 p-6">
      <div>
        <img src="/icon.svg" alt="" className="mb-6 size-14 rounded-xl" />
        <h1 className="text-3xl font-bold tracking-tight">ShiftSwap</h1>
        <p className="mt-1 text-muted">Can&apos;t make a shift? Hand it to a coworker.</p>
      </div>
      <form onSubmit={submit} className="space-y-4">
        <label className="block space-y-1">
          <span className="font-medium">Email</span>
          <input name="email" type="email" autoComplete="email" required className="field" />
        </label>
        <label className="block space-y-1">
          <span className="font-medium">Password</span>
          <input name="password" type="password" autoComplete="current-password" required className="field" />
        </label>
        {error && (
          <p role="alert" className="text-stop">
            {error}
          </p>
        )}
        <button className="button w-full" disabled={busy}>
          Sign in
        </button>
      </form>
    </main>
  );
}
