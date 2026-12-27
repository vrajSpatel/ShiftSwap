import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { app } from '../src/app.ts';
import { startLiveUpdates } from '../src/live.ts';
import { addLocation, addShift, addUser, cookieFor, post, resetDb } from './helpers.ts';

const server = createServer(app);
const sockets: Socket[] = [];
let url: string;

function connect(cookie: string) {
  const socket = io(url, { extraHeaders: { cookie }, reconnection: false, forceNew: true });
  sockets.push(socket);
  return new Promise<Socket>((resolve, reject) => {
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', reject);
  });
}

beforeAll(async () => {
  await resetDb();
  startLiveUpdates(server);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  url = `http://localhost:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  sockets.forEach((socket) => socket.close());
  server.close();
});

it('refuses a socket without a session', async () => {
  await expect(connect('')).rejects.toThrow('Please sign in.');
});

it('updates open screens at the same location only', async () => {
  const store = await addLocation();
  const hotel = await addLocation({ name: 'Hotel' });
  const owner = await addUser('Owner', store.id);
  const coworker = await addUser('Coworker', store.id);
  const outsider = await addUser('Outsider', hotel.id);
  const shift = await addShift(owner.id, store.id);

  const screen = await connect(cookieFor(coworker));
  const outsiderScreen = await connect(cookieFor(outsider));
  let leaked = false;
  outsiderScreen.onAny(() => (leaked = true));

  const times: number[] = [];
  for (let i = 0; i < 50; i++) {
    const start = performance.now();
    const updated = new Promise<void>((resolve) => screen.once('changed', resolve));
    const res = await post(owner, `/shifts/${shift.id}/trade`).expect(201);
    await updated;
    times.push(performance.now() - start);
    await post(owner, `/trades/${res.body.id}/withdraw`).expect(200);
  }

  times.sort((a, b) => a - b);
  console.log(`Post to live update over 50 runs: median ${times[25].toFixed(1)} ms, p95 ${times[47].toFixed(1)} ms`);
  expect(leaked).toBe(false);
});
