import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';

export const socket = io({ autoConnect: false });

export async function api<T = void>(path: string, method = 'GET', body?: object): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body && { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) {
    const { error } = await res.json().catch(() => ({}));
    throw new Error(error ?? 'Could not reach the server. Please try again.');
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

// Loads data and keeps it fresh: reloads on every live update and after a lost connection.
export function useLiveData<T>(path: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const request = ++latest.current;
    try {
      const result = await api<T>(path);
      if (request !== latest.current) return;
      setData(result);
      setError('');
    } catch (err) {
      if (request === latest.current) setError((err as Error).message);
    }
  }, [path]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is only set after the request
    reload();
    socket.on('changed', reload);
    socket.on('connect', reload);
    return () => {
      socket.off('changed', reload);
      socket.off('connect', reload);
    };
  }, [reload]);

  return { data, error, reload };
}
