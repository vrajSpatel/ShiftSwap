import { DateTime } from 'luxon';
import request from 'supertest';
import { app } from '../src/app.ts';
import { COOKIE, createToken } from '../src/auth.ts';
import { db } from '../src/db.ts';
import type { ShiftRole, UserRole } from '../src/generated/enums.ts';

// Wednesday of next week, so test shifts are always in the future and inside one week.
export const wednesday = DateTime.now().setZone('America/Halifax').startOf('week').plus({ weeks: 1, days: 2 });

export async function resetDb() {
  await db.$executeRaw`TRUNCATE "Location", "User", "Shift", "Trade", "AuditLog" RESTART IDENTITY CASCADE`;
}

export const addLocation = (settings = {}) => db.location.create({ data: { name: 'Store', ...settings } });

export function addUser(name: string, locationId: number, role: UserRole = 'WORKER') {
  return db.user.create({
    data: {
      name,
      email: `${name.toLowerCase()}@test.com`,
      passwordHash: '',
      role,
      trainedFor: role === 'WORKER' ? ['CASHIER'] : [],
      locations: { connect: { id: locationId } },
    },
  });
}

export function addShift(ownerId: number, locationId: number, day = 0, hour = 9, role: ShiftRole = 'CASHIER') {
  const start = wednesday.plus({ days: day }).set({ hour });
  return db.shift.create({
    data: { ownerId, locationId, role, startsAt: start.toJSDate(), endsAt: start.plus({ hours: 8 }).toJSDate() },
  });
}

export const cookieFor = (user: { id: number }) => `${COOKIE}=${createToken(user.id)}`;

export const get = (user: { id: number }, path: string) => request(app).get(`/api${path}`).set('Cookie', cookieFor(user));

export const post = (user: { id: number }, path: string, body = {}) =>
  request(app).post(`/api${path}`).set('Cookie', cookieFor(user)).send(body);
