import type { BookingStatus } from '../api/types';

export const OPENING_TIME = '10:00';
export const CLOSING_TIME = '23:00';

export const STATUS_LABELS: Record<BookingStatus, string> = {
  Confirmed: 'Подтверждена',
  Completed: 'Завершена',
  Cancelled: 'Отменена',
};

export function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function toDateString(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function todayString(): string {
  return toDateString(new Date());
}

export function parseLocalDate(dateString: string): Date {
  const [year, month, day] = dateString.split('-').map(Number);
  return new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1);
}

export function addDays(dateString: string, days: number): string {
  const date = parseLocalDate(dateString);
  date.setDate(date.getDate() + days);
  return toDateString(date);
}

export function formatDateLong(dateString: string, withWeekday = false): string {
  const options: Intl.DateTimeFormatOptions = {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  };
  if (withWeekday) {
    options.weekday = 'short';
  }
  return new Intl.DateTimeFormat('ru-RU', options)
    .format(parseLocalDate(dateString))
    .replace(' г.', '');
}

export function formatDateShort(dateString: string): string {
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(parseLocalDate(dateString));
}

export function formatDayMonth(dateString: string): string {
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
  }).format(parseLocalDate(dateString));
}

export function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) {
    return `${rest} мин`;
  }
  if (rest === 0) {
    return `${hours} ч`;
  }
  return `${hours} ч ${rest} мин`;
}

export function pluralize(count: number, one: string, few: string, many: string): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) {
    return one;
  }
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return few;
  }
  return many;
}

export function guestsLabel(count: number): string {
  return `${count} ${pluralize(count, 'гость', 'гостя', 'гостей')}`;
}

// Максимум гостей — совпадает с BookingRules.MaxGuests на бэкенде.
export const MAX_GUESTS = 20;

// Родительный падеж: «до 2 гостей», «не более 1 гостя».
export function guestsLimitLabel(count: number): string {
  return `${count} ${pluralize(count, 'гостя', 'гостей', 'гостей')}`;
}

export function tablesLabel(count: number): string {
  return `${count} ${pluralize(count, 'столик', 'столика', 'столиков')}`;
}

export function bookingsLabel(count: number): string {
  return `${count} ${pluralize(count, 'бронь', 'брони', 'броней')}`;
}

export function toMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
}

export function minutesToTime(total: number): string {
  return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
}

export const START_TIME_OPTIONS: string[] = (() => {
  const result: string[] = [];
  for (let minutes = toMinutes(OPENING_TIME); minutes < toMinutes(CLOSING_TIME); minutes += 30) {
    result.push(minutesToTime(minutes));
  }
  return result;
})();

export const DURATION_OPTIONS = [60, 90, 120, 150, 180, 210, 240];

export function startTimeOptionsForDuration(durationMinutes: number): string[] {
  return START_TIME_OPTIONS.filter(
    (time) => toMinutes(time) + durationMinutes <= toMinutes(CLOSING_TIME),
  );
}

export function canCancelBooking(booking: {
  status: BookingStatus;
  date: string;
  startTime: string;
}): boolean {
  if (booking.status !== 'Confirmed') {
    return false;
  }
  const start = parseLocalDate(booking.date);
  const [hours, minutes] = booking.startTime.split(':').map(Number);
  start.setHours(hours ?? 0, minutes ?? 0, 0, 0);
  return start.getTime() > Date.now();
}

export function statusClass(status: BookingStatus): string {
  switch (status) {
    case 'Confirmed':
      return 'status-confirmed';
    case 'Completed':
      return 'status-completed';
    case 'Cancelled':
      return 'status-cancelled';
  }
}

export function getDefaultBookingSlot(): { date: string; startTime: string } {
  const now = new Date();
  const today = todayString();
  const latestStartForTwoHours = toMinutes(CLOSING_TIME) - 120;
  const roundedNow = Math.ceil((now.getHours() * 60 + now.getMinutes() + 30) / 30) * 30;
  const preferred = Math.max(roundedNow, toMinutes('19:00'));

  if (preferred <= latestStartForTwoHours) {
    return { date: today, startTime: minutesToTime(preferred) };
  }

  return { date: addDays(today, 1), startTime: '19:00' };
}
