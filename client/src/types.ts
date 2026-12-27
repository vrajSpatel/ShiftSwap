export type ShiftRole = 'CASHIER' | 'FRONT_DESK' | 'HOUSEKEEPING';

export interface Location {
  id: number;
  name: string;
  timezone: string;
  weeklyHoursCap: number;
  minRestHours: number;
  autoApprove: boolean;
}

export interface User {
  id: number;
  name: string;
  role: 'WORKER' | 'MANAGER';
  locations: Location[];
}

export interface Shift {
  id: number;
  role: ShiftRole;
  startsAt: string;
  endsAt: string;
  location: Location;
}

export interface MyShift extends Shift {
  trades: { id: number; status: 'OPEN' | 'PENDING' }[];
}

export interface Trade {
  id: number;
  status: 'OPEN' | 'PENDING';
  note: string | null;
  shift: Shift;
  postedBy: { id: number; name: string };
  claimedBy: { id: number; name: string } | null;
  problems: string[];
}

export interface AuditEntry {
  id: number;
  action: string;
  actor: { name: string };
  location: Location;
  shift: Omit<Shift, 'location'> | null;
  before: Record<string, unknown>;
  after: Record<string, unknown>;
  createdAt: string;
}

export type Notify = (message: string) => void;
