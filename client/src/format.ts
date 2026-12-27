import { DateTime } from 'luxon';
import type { Shift, ShiftRole } from './types';

export const roleNames: Record<ShiftRole, string> = {
  CASHIER: 'Cashier',
  FRONT_DESK: 'Front desk',
  HOUSEKEEPING: 'Housekeeping',
};

export const roleColors: Record<ShiftRole, string> = {
  CASHIER: 'bg-cashier',
  FRONT_DESK: 'bg-front-desk',
  HOUSEKEEPING: 'bg-housekeeping',
};

const formatHour = (time: DateTime) => time.toFormat(time.minute ? 'h:mm a' : 'h a');

export const formatDay = (iso: string, timezone: string) =>
  DateTime.fromISO(iso, { zone: timezone }).toFormat('ccc d LLL');

export function formatHours({ startsAt, endsAt }: Pick<Shift, 'startsAt' | 'endsAt'>, timezone: string) {
  const [start, end] = [startsAt, endsAt].map((iso) => DateTime.fromISO(iso, { zone: timezone }));
  return `${formatHour(start)} – ${formatHour(end)}`;
}
