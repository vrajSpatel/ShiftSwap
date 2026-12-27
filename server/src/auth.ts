import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { db } from './db.ts';
import { AppError } from './errors.ts';
import type { UserRole } from './generated/enums.ts';

const WEEK = 7 * 24 * 60 * 60;

export const COOKIE = 'session';
export const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
} as const;
export const cookieMaxAge = WEEK * 1000;

function secret() {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not set');
  return process.env.JWT_SECRET;
}

export const createToken = (userId: number) => jwt.sign({ userId }, secret(), { expiresIn: WEEK });

// The user is loaded on every request, so a role or location change applies right away.
export async function findUserByToken(token: string | undefined) {
  if (!token) return null;
  let userId: number;
  try {
    ({ userId } = jwt.verify(token, secret()) as { userId: number });
  } catch {
    return null;
  }
  return db.user.findUnique({
    where: { id: userId },
    omit: { passwordHash: true },
    include: { locations: true },
  });
}

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof findUserByToken>>>;

declare module 'express-serve-static-core' {
  interface Request {
    user: CurrentUser;
  }
}

export const requireUser: RequestHandler = async (req, _res, next) => {
  const user = await findUserByToken(req.cookies[COOKIE]);
  if (!user) throw new AppError(401, 'Please sign in.');
  req.user = user;
  next();
};

export const requireRole =
  (role: UserRole): RequestHandler =>
  (req, _res, next) => {
    if (req.user.role !== role) throw new AppError(403, `Only a ${role.toLowerCase()} can do that.`);
    next();
  };
