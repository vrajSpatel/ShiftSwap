import { DateTime } from 'luxon';
import type { CurrentUser } from './auth.ts';
import { db, type Tx } from './db.ts';
import { AppError } from './errors.ts';
import type { Location, Shift } from './generated/client.ts';
import type { ShiftRole } from './generated/enums.ts';
import { sendChanged, sendNotice } from './live.ts';
import { checkRules } from './rules/index.ts';

const tradeDetails = {
  shift: { include: { location: true, owner: { select: { name: true } } } },
  postedBy: { select: { id: true, name: true } },
  claimedBy: { select: { id: true, name: true, trainedFor: true } },
} as const;

type TradeDetails = NonNullable<Awaited<ReturnType<typeof findTrade>>>;

const findTrade = (tx: Tx, id: number) => tx.trade.findUnique({ where: { id }, include: tradeDetails });

const worksAt = (user: CurrentUser, locationId: number) => user.locations.some(({ id }) => id === locationId);

const describe = (shift: Shift & { location: Location }) =>
  DateTime.fromJSDate(shift.startsAt, { zone: shift.location.timezone }).toFormat("ccc d LLL, h:mm a 'shift'");

// Holds the shift row until the transaction ends. Anyone else acting on the same shift
// waits here, then reads the trade as the first person left it.
async function lockTrade(tx: Tx, tradeId: number, user: CurrentUser) {
  await tx.$queryRaw`
    SELECT s.id FROM "Shift" s JOIN "Trade" t ON t."shiftId" = s.id
    WHERE t.id = ${tradeId} FOR UPDATE OF s`;
  const trade = await findTrade(tx, tradeId);
  if (!trade || !worksAt(user, trade.shift.locationId)) throw new AppError(404, 'Trade not found.');
  return trade;
}

// Stops one person from claiming two clashing shifts at the same moment.
const lockUser = (tx: Tx, userId: number) => tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;

// Shifts a worker owns plus those they've claimed and are waiting on.
export const loadSchedule = (tx: Tx, userId: number) =>
  tx.shift.findMany({
    where: {
      endsAt: { gt: DateTime.now().minus({ days: 8 }).toJSDate() },
      OR: [{ ownerId: userId }, { trades: { some: { claimedById: userId, status: 'PENDING' } } }],
    },
  });

export function findProblems(shift: Shift & { location: Location }, trainedFor: ShiftRole[], schedule: Shift[]) {
  if (shift.startsAt <= new Date()) return ['This shift has already started.'];
  const { weeklyHoursCap, minRestHours, timezone } = shift.location;
  return checkRules({
    shift,
    schedule: schedule.filter((other) => other.id !== shift.id),
    trainedFor,
    weeklyHoursCap,
    minRestHours,
    timezone,
  });
}

const snapshot = (trade: TradeDetails) => ({
  status: trade.status,
  owner: trade.shift.owner.name,
  claimedBy: trade.claimedBy?.name ?? null,
});

async function saveAudit(tx: Tx, actorId: number, action: string, before: TradeDetails | null, tradeId: number) {
  const after = (await findTrade(tx, tradeId))!;
  await tx.auditLog.create({
    data: {
      locationId: after.shift.locationId,
      shiftId: after.shiftId,
      actorId,
      action,
      before: before ? snapshot(before) : {},
      after: snapshot(after),
    },
  });
  return after;
}

const handOver = (tx: Tx, trade: TradeDetails, newOwnerId: number) =>
  tx.trade.update({
    where: { id: trade.id },
    data: { status: 'APPROVED', shift: { update: { ownerId: newOwnerId } } },
  });

export async function postShift(shiftId: number, user: CurrentUser, note?: string) {
  const trade = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Shift" WHERE id = ${shiftId} FOR UPDATE`;
    const shift = await tx.shift.findUnique({
      where: { id: shiftId, ownerId: user.id },
      include: { trades: { where: { status: { in: ['OPEN', 'PENDING'] } } } },
    });
    if (!shift) throw new AppError(404, 'Shift not found.');
    if (shift.startsAt <= new Date()) throw new AppError(409, 'This shift has already started.');
    if (shift.trades.length) throw new AppError(409, 'This shift is already up for trade.');

    const { id } = await tx.trade.create({ data: { shiftId, postedById: user.id, note } });
    return saveAudit(tx, user.id, 'posted', null, id);
  });

  const { shift } = trade;
  sendChanged(shift.locationId);
  sendNotice(`location:${shift.locationId}`, `${user.name} is giving away their ${describe(shift)}.`, user.id);
  return trade;
}

export async function withdrawTrade(tradeId: number, user: CurrentUser) {
  const trade = await db.$transaction(async (tx) => {
    const before = await lockTrade(tx, tradeId, user);
    if (before.postedById !== user.id) throw new AppError(403, 'You can only take back your own shift.');
    if (before.status !== 'OPEN') throw new AppError(409, 'Someone has already claimed this shift.');

    await tx.trade.update({ where: { id: tradeId }, data: { status: 'WITHDRAWN' } });
    return saveAudit(tx, user.id, 'withdrew', before, tradeId);
  });
  sendChanged(trade.shift.locationId);
  return trade;
}

export async function claimTrade(tradeId: number, user: CurrentUser) {
  const trade = await db.$transaction(async (tx) => {
    const before = await lockTrade(tx, tradeId, user);
    if (before.postedById === user.id) throw new AppError(409, 'This is your own shift.');
    if (before.status === 'WITHDRAWN') throw new AppError(409, 'This shift is no longer up for trade.');
    if (before.status !== 'OPEN') throw new AppError(409, 'This shift is already taken.');

    await lockUser(tx, user.id);
    const problems = findProblems(before.shift, user.trainedFor, await loadSchedule(tx, user.id));
    if (problems.length) throw new AppError(422, problems.join(' '));

    await tx.trade.update({ where: { id: tradeId }, data: { status: 'PENDING', claimedById: user.id } });
    const claimed = await saveAudit(tx, user.id, 'claimed', before, tradeId);
    if (!claimed.shift.location.autoApprove) return claimed;

    await handOver(tx, claimed, user.id);
    return saveAudit(tx, user.id, 'auto-approved', claimed, tradeId);
  });

  const { shift, status, postedById } = trade;
  sendChanged(shift.locationId);
  if (status === 'APPROVED') {
    sendNotice(`user:${postedById}`, `${user.name} is now working your ${describe(shift)}.`);
  } else {
    sendNotice(`user:${postedById}`, `${user.name} claimed your ${describe(shift)}. Waiting for approval.`);
    sendNotice(`managers:${shift.locationId}`, `${user.name} wants to take a ${describe(shift)}.`);
  }
  return trade;
}

export async function decideTrade(tradeId: number, manager: CurrentUser, approve: boolean) {
  const trade = await db.$transaction(async (tx) => {
    const before = await lockTrade(tx, tradeId, manager);
    const { status, claimedBy, shift } = before;
    if (status !== 'PENDING' || !claimedBy) throw new AppError(409, 'This trade is not waiting for approval.');

    if (!approve) {
      await tx.trade.update({ where: { id: tradeId }, data: { status: 'REJECTED' } });
      return saveAudit(tx, manager.id, 'rejected', before, tradeId);
    }

    // The claimer's schedule or the rules may have changed since the claim.
    await lockUser(tx, claimedBy.id);
    const problems = findProblems(shift, claimedBy.trainedFor, await loadSchedule(tx, claimedBy.id));
    if (problems.length) throw new AppError(422, `${claimedBy.name} can't take this shift now: ${problems.join(' ')}`);

    await handOver(tx, before, claimedBy.id);
    return saveAudit(tx, manager.id, 'approved', before, tradeId);
  });

  const result = approve ? 'approved' : 'rejected';
  sendChanged(trade.shift.locationId);
  for (const userId of [trade.postedById, trade.claimedById]) {
    sendNotice(`user:${userId}`, `The trade for the ${describe(trade.shift)} was ${result}.`);
  }
  return trade;
}

const listTrades = (where: object) =>
  db.trade.findMany({ where, include: tradeDetails, orderBy: { shift: { startsAt: 'asc' } } });

// Trades a worker can act on or is part of. Each open one lists why they can't take it, if anything.
export async function listForWorker(user: CurrentUser) {
  const [trades, schedule] = await Promise.all([
    listTrades({
      shift: { startsAt: { gt: new Date() }, locationId: { in: user.locations.map(({ id }) => id) } },
      OR: [{ status: 'OPEN' }, { status: 'PENDING', OR: [{ postedById: user.id }, { claimedById: user.id }] }],
    }),
    loadSchedule(db, user.id),
  ]);
  return trades.map((trade) => ({
    ...trade,
    problems:
      trade.status === 'OPEN' && trade.postedById !== user.id
        ? findProblems(trade.shift, user.trainedFor, schedule)
        : [],
  }));
}

export const listForManager = (user: CurrentUser) =>
  listTrades({ status: 'PENDING', shift: { locationId: { in: user.locations.map(({ id }) => id) } } });
