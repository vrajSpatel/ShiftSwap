import bcrypt from 'bcryptjs';
import { DateTime } from 'luxon';
import { db } from '../src/db.ts';
import type { ShiftRole } from '../src/generated/enums.ts';
import { claimTrade, postShift } from '../src/trades.ts';

const timezone = 'America/Halifax';

await db.auditLog.deleteMany();
await db.trade.deleteMany();
await db.shift.deleteMany();
await db.user.deleteMany();
await db.location.deleteMany();

const store = await db.location.create({ data: { name: 'Downtown Store', timezone } });
const hotel = await db.location.create({ data: { name: 'Harbourfront Hotel', timezone } });
const passwordHash = await bcrypt.hash('password', 10);

function addUser(name: string, locations: { id: number }[], trainedFor: ShiftRole[]) {
  return db.user.create({
    data: {
      name,
      email: `${name.split(' ')[0].toLowerCase()}@shiftswap.test`,
      passwordHash,
      role: trainedFor.length ? 'WORKER' : 'MANAGER',
      trainedFor,
      locations: { connect: locations.map(({ id }) => ({ id })) },
    },
    include: { locations: true },
  });
}

await addUser('Grace Tran', [store], []);
await addUser('Omar Haddad', [hotel], []);
const maya = await addUser('Maya Collins', [store], ['CASHIER']);
const liam = await addUser('Liam Boudreau', [store], ['CASHIER']);
const priya = await addUser('Priya Nair', [store], ['CASHIER']);
const noah = await addUser('Noah MacLeod', [store, hotel], ['CASHIER', 'FRONT_DESK']);
const ava = await addUser('Ava Chen', [hotel], ['FRONT_DESK', 'HOUSEKEEPING']);
const ethan = await addUser('Ethan Doyle', [hotel], ['FRONT_DESK']);
const sofia = await addUser('Sofia Ramos', [hotel], ['HOUSEKEEPING']);

// Same pattern both weeks: [day of week from Monday = 1, start hour, length in hours]
const pattern: [typeof maya, typeof store, ShiftRole, [number, number, number][]][] = [
  [maya, store, 'CASHIER', [[1, 9, 8], [2, 9, 8], [4, 14, 8], [6, 10, 8]]],
  [liam, store, 'CASHIER', [[1, 14, 8], [3, 9, 8], [5, 9, 8], [7, 10, 8]]],
  [priya, store, 'CASHIER', [[2, 14, 8], [3, 14, 8], [5, 14, 8], [6, 14, 8]]],
  [noah, store, 'CASHIER', [[4, 9, 8]]],
  [noah, hotel, 'FRONT_DESK', [[1, 15, 8], [6, 7, 8]]],
  [ava, hotel, 'FRONT_DESK', [[1, 7, 8], [2, 7, 8], [3, 7, 8], [4, 7, 8], [5, 7, 8]]],
  [ethan, hotel, 'FRONT_DESK', [[2, 15, 8], [3, 15, 8], [4, 15, 8], [5, 23, 8]]],
  [sofia, hotel, 'HOUSEKEEPING', [[1, 9, 8], [3, 9, 8], [5, 9, 8], [7, 9, 6]]],
];

const monday = DateTime.now().setZone(timezone).startOf('week');
await db.shift.createMany({
  data: [0, 1].flatMap((week) =>
    pattern.flatMap(([owner, location, role, shifts]) =>
      shifts.map(([day, hour, length]) => {
        const start = monday.plus({ weeks: week, days: day - 1 }).set({ hour });
        return {
          ownerId: owner.id,
          locationId: location.id,
          role,
          startsAt: start.toJSDate(),
          endsAt: start.plus({ hours: length }).toJSDate(),
        };
      }),
    ),
  ),
});

async function postNextWeek(owner: typeof maya, day: number, note: string) {
  const from = monday.plus({ weeks: 1, days: day - 1 });
  const shift = await db.shift.findFirstOrThrow({
    where: { ownerId: owner.id, startsAt: { gte: from.toJSDate(), lt: from.plus({ days: 1 }).toJSDate() } },
  });
  return postShift(shift.id, owner, note);
}

await postNextWeek(priya, 6, "My cousin's wedding is that night");
await postNextWeek(sofia, 3, 'Exam in the morning');
const pending = await postNextWeek(ethan, 2, 'Dentist at 4');
await claimTrade(pending.id, noah);

console.log('Seeded. Sign in as maya@shiftswap.test or grace@shiftswap.test with "password".');
await db.$disconnect();
