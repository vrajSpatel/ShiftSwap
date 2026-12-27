import bcrypt from 'bcryptjs';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { app } from '../src/app.ts';
import { db } from '../src/db.ts';
import type { Location, Shift, User } from '../src/generated/client.ts';
import { addLocation, addShift, addUser, cookieFor, get, post, resetDb } from './helpers.ts';

let store: Location;
let owner: User;
let coworker: User;
let manager: User;
let shift: Shift;

beforeEach(async () => {
  await resetDb();
  store = await addLocation();
  owner = await addUser('Owner', store.id);
  coworker = await addUser('Coworker', store.id);
  manager = await addUser('Manager', store.id, 'MANAGER');
  shift = await addShift(owner.id, store.id);
});

const postTrade = async (shiftId = shift.id): Promise<number> =>
  (await post(owner, `/shifts/${shiftId}/trade`).expect(201)).body.id;

const ownerOf = async (shiftId: number) => (await db.shift.findUniqueOrThrow({ where: { id: shiftId } })).ownerId;

describe('claiming at the same time', () => {
  it('lets exactly one of 25 people win', async () => {
    const claimers = await Promise.all(Array.from({ length: 25 }, (_, i) => addUser(`Worker${i}`, store.id)));
    const id = await postTrade();

    const responses = await Promise.all(claimers.map((user) => post(user, `/trades/${id}/claim`)));

    const winners = responses.filter((res) => res.status === 200);
    const losers = responses.filter((res) => res.status === 409);
    expect(winners).toHaveLength(1);
    expect(losers).toHaveLength(24);
    expect(new Set(losers.map((res) => res.body.error))).toEqual(new Set(['This shift is already taken.']));

    const trade = await db.trade.findUniqueOrThrow({ where: { id } });
    expect(trade.claimedById).toBe(winners[0].body.claimedById);
    expect(await db.auditLog.count({ where: { action: 'claimed' } })).toBe(1);
  });

  it('stops one person from claiming two overlapping shifts', async () => {
    const other = await addShift(owner.id, store.id, 0, 12);
    const ids = [await postTrade(), await postTrade(other.id)];

    const responses = await Promise.all(ids.map((id) => post(coworker, `/trades/${id}/claim`)));

    expect(responses.map((res) => res.status).sort()).toEqual([200, 422]);
  });
});

describe('trade flow', () => {
  it('hands the shift over once a manager approves', async () => {
    const id = await postTrade();
    await post(coworker, `/trades/${id}/claim`).expect(200);
    expect(await ownerOf(shift.id)).toBe(owner.id);

    await post(manager, `/manager/trades/${id}/approve`).expect(200);
    expect(await ownerOf(shift.id)).toBe(coworker.id);

    const { body: logs } = await get(manager, '/manager/audit').expect(200);
    expect(logs.map((log: { action: string }) => log.action)).toEqual(['approved', 'claimed', 'posted']);
    expect(logs[0]).toMatchObject({
      actor: { name: 'Manager' },
      before: { status: 'PENDING', owner: 'Owner', claimedBy: 'Coworker' },
      after: { status: 'APPROVED', owner: 'Coworker', claimedBy: 'Coworker' },
    });
  });

  it('leaves the shift with its owner when rejected, and lets them post it again', async () => {
    const id = await postTrade();
    await post(coworker, `/trades/${id}/claim`).expect(200);
    await post(manager, `/manager/trades/${id}/reject`).expect(200);

    expect(await ownerOf(shift.id)).toBe(owner.id);
    await postTrade();
  });

  it('skips the manager when auto-approve is on', async () => {
    await db.location.update({ where: { id: store.id }, data: { autoApprove: true } });
    const id = await postTrade();

    const res = await post(coworker, `/trades/${id}/claim`).expect(200);

    expect(res.body.status).toBe('APPROVED');
    expect(await ownerOf(shift.id)).toBe(coworker.id);
  });

  it('checks the rules on claim', async () => {
    await addShift(coworker.id, store.id, 0, 12);
    const id = await postTrade();

    const { body: trades } = await get(coworker, '/trades').expect(200);
    expect(trades[0].problems).toEqual(['You already have a shift at that time.']);

    const res = await post(coworker, `/trades/${id}/claim`).expect(422);
    expect(res.body.error).toMatch(/already have a shift/);
  });

  it('checks the rules again on approval', async () => {
    const id = await postTrade();
    await post(coworker, `/trades/${id}/claim`).expect(200);
    await addShift(coworker.id, store.id, 0, 12);

    const res = await post(manager, `/manager/trades/${id}/approve`).expect(422);

    expect(res.body.error).toMatch(/Coworker can't take this shift now/);
    expect(await ownerOf(shift.id)).toBe(owner.id);
  });

  it('only lets an unclaimed shift be taken back', async () => {
    const first = await postTrade();
    await post(owner, `/trades/${first}/withdraw`).expect(200);
    await post(coworker, `/trades/${first}/claim`).expect(409);

    const second = await postTrade();
    await post(coworker, `/trades/${second}/claim`).expect(200);
    await post(owner, `/trades/${second}/withdraw`).expect(409);
  });

  it('rejects posting the same shift twice', async () => {
    await postTrade();
    await post(owner, `/shifts/${shift.id}/trade`).expect(409);
  });

  it('rejects posting or claiming a shift that has started', async () => {
    const past = await addShift(owner.id, store.id, -14);
    await post(owner, `/shifts/${past.id}/trade`).expect(409);

    const id = await postTrade();
    await db.shift.update({ where: { id: shift.id }, data: { startsAt: new Date(Date.now() - 1000) } });
    await post(coworker, `/trades/${id}/claim`).expect(422);
  });
});

describe('access', () => {
  it('signs in with the right password only', async () => {
    const passwordHash = await bcrypt.hash('secret', 4);
    await db.user.update({ where: { id: owner.id }, data: { passwordHash } });

    await request(app).post('/api/auth/login').send({ email: owner.email, password: 'wrong' }).expect(401);
    const res = await request(app).post('/api/auth/login').send({ email: owner.email, password: 'secret' }).expect(204);
    const [cookie] = res.headers['set-cookie'];
    expect(cookie).toMatch(/HttpOnly/);

    const me = await request(app).get('/api/auth/me').set('Cookie', cookie).expect(200);
    expect(me.body.name).toBe('Owner');
    expect(me.body).not.toHaveProperty('passwordHash');
  });

  it('turns away visitors and forged sessions', async () => {
    await request(app).get('/api/shifts').expect(401);
    await request(app).get('/api/shifts').set('Cookie', 'session=forged').expect(401);
  });

  it('keeps workers and managers to their own actions', async () => {
    const id = await postTrade();
    await post(manager, `/trades/${id}/claim`).expect(403);
    await post(coworker, `/trades/${id}/claim`).expect(200);
    await post(coworker, `/manager/trades/${id}/approve`).expect(403);
    await get(coworker, '/manager/audit').expect(403);
  });

  it("does not let people touch another location's shifts", async () => {
    const hotel = await addLocation({ name: 'Hotel' });
    const hotelManager = await addUser('HotelManager', hotel.id, 'MANAGER');
    const hotelWorker = await addUser('HotelWorker', hotel.id);
    const id = await postTrade();

    expect((await get(hotelWorker, '/trades').expect(200)).body).toEqual([]);
    await post(hotelWorker, `/trades/${id}/claim`).expect(404);
    await post(coworker, `/trades/${id}/claim`).expect(200);
    await post(hotelManager, `/manager/trades/${id}/approve`).expect(404);
    expect((await get(hotelManager, '/manager/audit').expect(200)).body).toEqual([]);
  });

  it("does not let someone post a coworker's shift", async () => {
    await post(coworker, `/shifts/${shift.id}/trade`).expect(404);
  });
});

describe('location rules', () => {
  const save = (user: User, body: object) =>
    request(app).put(`/api/manager/locations/${store.id}`).set('Cookie', cookieFor(user)).send(body);

  it('saves valid settings and logs the change', async () => {
    await save(manager, { weeklyHoursCap: 7, minRestHours: 10, autoApprove: false }).expect(200);

    const id = await postTrade();
    const res = await post(coworker, `/trades/${id}/claim`).expect(422);
    expect(res.body.error).toMatch(/limit is 7h/);

    const log = await db.auditLog.findFirstOrThrow({ where: { action: 'changed rules' } });
    expect(log.before).toMatchObject({ weeklyHoursCap: 40 });
    expect(log.after).toMatchObject({ weeklyHoursCap: 7 });
  });

  it('refuses invalid settings', async () => {
    await save(manager, { weeklyHoursCap: -1, minRestHours: 8, autoApprove: false }).expect(400);
  });
});

it('exports upcoming shifts as a calendar file', async () => {
  const res = await get(owner, '/shifts/calendar.ics').expect(200);

  expect(res.headers['content-type']).toMatch('text/calendar');
  expect(res.text).toContain('SUMMARY:cashier at Store');
  expect(res.text).toContain(`DTSTART:${shift.startsAt.toISOString().replace(/[-:]|\.000/g, '')}`);
  expect(res.text.match(/BEGIN:VEVENT/g)).toHaveLength(1);
});
