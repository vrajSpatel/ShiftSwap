import bcrypt from 'bcryptjs';
import cookieParser from 'cookie-parser';
import express, { type ErrorRequestHandler, Router } from 'express';
import { z, ZodError } from 'zod';
import { COOKIE, cookieMaxAge, cookieOptions, createToken, requireRole, requireUser } from './auth.ts';
import { toCalendar } from './calendar.ts';
import { db } from './db.ts';
import { AppError } from './errors.ts';
import { sendChanged } from './live.ts';
import { claimTrade, decideTrade, listForManager, listForWorker, postShift, withdrawTrade } from './trades.ts';

const idParam = z.coerce.number().int().positive().max(2 ** 31 - 1);
const loginBody = z.object({ email: z.string().trim().toLowerCase(), password: z.string() });
const postBody = z.object({ note: z.string().trim().max(200).optional() });
const settingsBody = z.object({
  weeklyHoursCap: z.number().int().min(1).max(80),
  minRestHours: z.number().int().min(0).max(24),
  autoApprove: z.boolean(),
});

const auth = Router()
  .post('/login', async (req, res) => {
    const { email, password } = loginBody.parse(req.body);
    const user = await db.user.findUnique({ where: { email } });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new AppError(401, 'Wrong email or password.');
    }
    res.cookie(COOKIE, createToken(user.id), { ...cookieOptions, maxAge: cookieMaxAge }).sendStatus(204);
  })
  .post('/logout', (_req, res) => {
    res.clearCookie(COOKIE, cookieOptions).sendStatus(204);
  })
  .get('/me', requireUser, (req, res) => {
    res.json(req.user);
  });

const worker = Router()
  .get('/shifts', async (req, res) => {
    const shifts = await db.shift.findMany({
      where: { ownerId: req.user.id },
      include: { location: true, trades: { where: { status: { in: ['OPEN', 'PENDING'] } } } },
      orderBy: { startsAt: 'asc' },
    });
    res.json(shifts);
  })
  .get('/shifts/calendar.ics', async (req, res) => {
    const shifts = await db.shift.findMany({
      where: { ownerId: req.user.id, endsAt: { gt: new Date() } },
      include: { location: true },
      orderBy: { startsAt: 'asc' },
    });
    res.attachment('shifts.ics').type('text/calendar').send(toCalendar(shifts));
  })
  .post('/shifts/:id/trade', async (req, res) => {
    const { note } = postBody.parse(req.body);
    res.status(201).json(await postShift(idParam.parse(req.params.id), req.user, note || undefined));
  })
  .get('/trades', async (req, res) => {
    res.json(await listForWorker(req.user));
  })
  .post('/trades/:id/claim', async (req, res) => {
    res.json(await claimTrade(idParam.parse(req.params.id), req.user));
  })
  .post('/trades/:id/withdraw', async (req, res) => {
    res.json(await withdrawTrade(idParam.parse(req.params.id), req.user));
  });

const manager = Router()
  .get('/trades', async (req, res) => {
    res.json(await listForManager(req.user));
  })
  .post('/trades/:id/approve', async (req, res) => {
    res.json(await decideTrade(idParam.parse(req.params.id), req.user, true));
  })
  .post('/trades/:id/reject', async (req, res) => {
    res.json(await decideTrade(idParam.parse(req.params.id), req.user, false));
  })
  .get('/audit', async (req, res) => {
    const logs = await db.auditLog.findMany({
      where: { locationId: { in: req.user.locations.map(({ id }) => id) } },
      include: { actor: { select: { name: true } }, shift: true, location: true },
      orderBy: { id: 'desc' },
      take: 100,
    });
    res.json(logs);
  })
  .put('/locations/:id', async (req, res) => {
    const id = idParam.parse(req.params.id);
    const settings = settingsBody.parse(req.body);
    const location = req.user.locations.find((item) => item.id === id);
    if (!location) throw new AppError(404, 'Location not found.');

    const { weeklyHoursCap, minRestHours, autoApprove } = location;
    const [updated] = await db.$transaction([
      db.location.update({ where: { id }, data: settings }),
      db.auditLog.create({
        data: {
          locationId: id,
          actorId: req.user.id,
          action: 'changed rules',
          before: { weeklyHoursCap, minRestHours, autoApprove },
          after: settings,
        },
      }),
    ]);
    sendChanged(id);
    res.json(updated);
  });

const handleError: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    res.status(400).json({ error: z.prettifyError(err) });
  } else if (err instanceof AppError || err.expose) {
    res.status(err.status).json({ error: err.message });
  } else {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
};

export const app = express()
  .use(express.json(), cookieParser())
  .use('/api/auth', auth)
  .use('/api/manager', requireUser, requireRole('MANAGER'), manager)
  .use('/api', requireUser, requireRole('WORKER'), worker)
  .use(express.static('../client/dist'))
  .use(handleError);
