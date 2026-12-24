import type {
  AdminInfo,
  Booking,
  BookingStatus,
  CreateBookingPayload,
  LoginResponse,
  RestaurantTable,
  Stats,
  TablePayload,
  Zone,
  ZonePayload,
} from './types';

const TOKEN_KEY = 'uyutny-dvor-admin-token';
const USERNAME_KEY = 'uyutny-dvor-admin-username';

// Базовый URL API: в production-сборке для GitHub Pages передаётся
// VITE_API_URL (адрес туннеля Cloudflare). Локально пустая строка —
// запросы идут на /api и проксируются Vite на localhost:5080.
const API_BASE = import.meta.env.VITE_API_URL ?? '';

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export const auth = {
  getToken: (): string | null => localStorage.getItem(TOKEN_KEY),
  getUsername: (): string => localStorage.getItem(USERNAME_KEY) ?? 'admin',
  save: (token: string, username: string): void => {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USERNAME_KEY, username);
  },
  clear: (): void => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USERNAME_KEY);
  },
};

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  auth?: boolean;
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const data: unknown = await response.json();
    if (data && typeof data === 'object') {
      const record = data as Record<string, unknown>;
      if (typeof record.message === 'string' && record.message.trim()) {
        return record.message;
      }
      if (typeof record.title === 'string' && record.title.trim()) {
        return record.title;
      }
      if (Array.isArray(record.errors)) {
        const first = record.errors.find((item) => typeof item === 'string');
        if (typeof first === 'string') {
          return first;
        }
      }
      if (record.errors && typeof record.errors === 'object') {
        for (const value of Object.values(record.errors as Record<string, unknown>)) {
          if (Array.isArray(value) && typeof value[0] === 'string') {
            return value[0];
          }
        }
      }
    }
  } catch {
    // Ответ не в формате JSON — используем сообщение по умолчанию.
  }
  return response.status === 401
    ? 'Требуется вход администратора.'
    : `Ошибка запроса (${response.status}).`;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.auth) {
    const token = auth.getToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}/api${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError('Не удалось соединиться с сервером. Проверьте, что API запущен.', 0);
  }

  if (!response.ok) {
    const message = await parseErrorMessage(response);
    if (response.status === 401 && options.auth) {
      auth.clear();
    }
    throw new ApiError(message, response.status);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError('Сервер вернул некорректный ответ.', response.status);
  }
}

function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

export interface AvailableTablesParams {
  date: string;
  startTime: string;
  durationMinutes: number;
  guests: number;
  zoneId?: number;
}

export interface AdminBookingsParams {
  from?: string;
  to?: string;
  status?: string;
  zoneId?: string;
  search?: string;
}

export const api = {
  // Зоны
  getZones: () => request<Zone[]>('/zones'),
  createZone: (payload: ZonePayload) =>
    request<Zone>('/zones', { method: 'POST', body: payload, auth: true }),
  updateZone: (id: number, payload: ZonePayload) =>
    request<Zone>(`/zones/${id}`, { method: 'PUT', body: payload, auth: true }),
  deleteZone: (id: number) => request<void>(`/zones/${id}`, { method: 'DELETE', auth: true }),

  // Столики
  getAvailableTables: (params: AvailableTablesParams) =>
    request<RestaurantTable[]>(
      `/tables/available${buildQuery({
        date: params.date,
        startTime: params.startTime,
        durationMinutes: params.durationMinutes,
        guests: params.guests,
        zoneId: params.zoneId,
      })}`,
    ),
  getAdminTables: () => request<RestaurantTable[]>('/admin/tables', { auth: true }),
  createTable: (payload: TablePayload) =>
    request<RestaurantTable>('/tables', { method: 'POST', body: payload, auth: true }),
  updateTable: (id: number, payload: TablePayload) =>
    request<RestaurantTable>(`/tables/${id}`, { method: 'PUT', body: payload, auth: true }),
  archiveTable: (id: number) => request<void>(`/tables/${id}`, { method: 'DELETE', auth: true }),
  restoreTable: (id: number) =>
    request<RestaurantTable>(`/tables/${id}/restore`, { method: 'POST', auth: true }),

  // Бронирования
  createBooking: (payload: CreateBookingPayload) =>
    request<Booking>('/bookings', { method: 'POST', body: payload }),
  lookupBooking: (code: string, phone: string) =>
    request<Booking>('/bookings/lookup', { method: 'POST', body: { code, phone } }),
  cancelBooking: (code: string, phone: string) =>
    request<Booking>(`/bookings/${encodeURIComponent(code)}/cancel`, {
      method: 'POST',
      body: { phone },
    }),

  // Администратор
  login: (username: string, password: string) =>
    request<LoginResponse>('/admin/login', { method: 'POST', body: { username, password } }),
  me: () => request<AdminInfo>('/admin/me', { auth: true }),
  getAdminBookings: (params: AdminBookingsParams) =>
    request<Booking[]>(
      `/admin/bookings${buildQuery({
        from: params.from,
        to: params.to,
        status: params.status,
        zoneId: params.zoneId,
        search: params.search,
      })}`,
      { auth: true },
    ),
  updateBookingStatus: (id: number, status: BookingStatus) =>
    request<Booking>(`/admin/bookings/${id}/status`, {
      method: 'PATCH',
      body: { status },
      auth: true,
    }),
  getStats: (params: { from?: string; to?: string }) =>
    request<Stats>(`/admin/stats${buildQuery({ from: params.from, to: params.to })}`, {
      auth: true,
    }),
};
