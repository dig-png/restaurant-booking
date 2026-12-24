export type BookingStatus = 'Confirmed' | 'Completed' | 'Cancelled';

export interface Zone {
  id: number;
  name: string;
  description: string | null;
  tablesCount: number;
}

export interface RestaurantTable {
  id: number;
  number: number;
  capacity: number;
  description: string | null;
  zoneId: number;
  zoneName: string;
  isActive: boolean;
}

export interface Booking {
  id: number;
  code: string;
  tableId: number;
  tableNumber: number;
  zoneName: string;
  tableCapacity: number;
  guestName: string;
  phone: string;
  email: string | null;
  comment: string | null;
  guestsCount: number;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  status: BookingStatus;
  createdAt: string;
}

export interface CreateBookingPayload {
  tableId: number;
  date: string;
  startTime: string;
  durationMinutes: number;
  guestsCount: number;
  guestName: string;
  phone: string;
  email?: string;
  comment?: string;
}

export interface BookingCriteria {
  date: string;
  startTime: string;
  durationMinutes: number;
  guests: number;
  zoneId: number | null;
}

export interface TablePayload {
  number: number;
  capacity: number;
  zoneId: number;
  description?: string;
}

export interface ZonePayload {
  name: string;
  description?: string;
}

export interface LoginResponse {
  token: string;
  username: string;
  expiresAt: string;
}

export interface AdminInfo {
  username: string;
}

export interface DayStats {
  date: string;
  confirmed: number;
  completed: number;
  cancelled: number;
  total: number;
}

export interface TopTable {
  tableId: number;
  number: number;
  zoneName: string;
  bookingsCount: number;
  guests: number;
}

export interface ZoneStats {
  zoneId: number;
  zoneName: string;
  bookingsCount: number;
  guests: number;
}

export interface Stats {
  from: string;
  to: string;
  totalBookings: number;
  confirmed: number;
  completed: number;
  cancelled: number;
  totalGuests: number;
  byDay: DayStats[];
  topTables: TopTable[];
  byZone: ZoneStats[];
}
