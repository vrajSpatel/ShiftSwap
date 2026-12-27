import type { Server as HttpServer } from 'node:http';
import cookieParser from 'cookie-parser';
import { Server } from 'socket.io';
import { COOKIE, findUserByToken } from './auth.ts';

let io: Server | undefined;

export function startLiveUpdates(server: HttpServer) {
  io = new Server(server);
  io.engine.use(cookieParser());

  io.use(async (socket, next) => {
    const { cookies } = socket.request as unknown as { cookies: Record<string, string> };
    const user = await findUserByToken(cookies[COOKIE]);
    if (!user) return next(new Error('Please sign in.'));

    socket.join(`user:${user.id}`);
    for (const { id } of user.locations) {
      socket.join(`location:${id}`);
      if (user.role === 'MANAGER') socket.join(`managers:${id}`);
    }
    next();
  });
}

// Screens reload their own data on "changed", so nobody is sent data they shouldn't see.
export function sendChanged(locationId: number) {
  io?.to(`location:${locationId}`).emit('changed');
}

export function sendNotice(room: string, message: string, exceptUserId?: number) {
  io?.to(room).except(`user:${exceptUserId}`).emit('notice', message);
}
