import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError } from '../../api/client';
import type { Booking, BookingStatus, Zone } from '../../api/types';
import { ConfirmDialog } from '../../components/Modal';
import { StatusBadge } from '../../components/StatusBadge';
import {
  bookingsLabel,
  formatDateShort,
  formatDuration,
  guestsLabel,
} from '../../utils/format';

interface AdminBookingsTabProps {
  onUnauthorized: () => void;
}

interface Filters {
  from: string;
  to: string;
  status: string;
  zoneId: string;
  search: string;
}

const EMPTY_FILTERS: Filters = { from: '', to: '', status: '', zoneId: '', search: '' };

export function AdminBookingsTab({ onUnauthorized }: AdminBookingsTabProps) {
  const [zones, setZones] = useState<Zone[]>([]);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<{
    booking: Booking;
    status: BookingStatus;
  } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  async function loadBookings(nextFilters: Filters) {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getAdminBookings({
        from: nextFilters.from || undefined,
        to: nextFilters.to || undefined,
        status: nextFilters.status || undefined,
        zoneId: nextFilters.zoneId || undefined,
        search: nextFilters.search.trim() || undefined,
      });
      setBookings(data);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof ApiError ? err.message : 'Не удалось загрузить список броней.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    api
      .getZones()
      .then((data) => {
        if (!cancelled) {
          setZones(data);
        }
      })
      .catch(() => {
        // Без списка зон фильтрация по зоне просто недоступна.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    api
      .getAdminBookings({})
      .then((data) => {
        if (!cancelled) {
          setBookings(data);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) {
          return;
        }
        if (err instanceof ApiError && err.status === 401) {
          onUnauthorized();
          return;
        }
        setError(err instanceof ApiError ? err.message : 'Не удалось загрузить список броней.');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [onUnauthorized]);

  function handleApply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void loadBookings(filters);
  }

  function handleReset() {
    setFilters(EMPTY_FILTERS);
    void loadBookings(EMPTY_FILTERS);
  }

  async function applyStatusChange() {
    if (!pendingAction) {
      return;
    }
    setActionBusy(true);
    setActionError(null);
    try {
      const updated = await api.updateBookingStatus(
        pendingAction.booking.id,
        pendingAction.status,
      );
      setBookings((previous) =>
        previous.map((item) => (item.id === updated.id ? updated : item)),
      );
      setPendingAction(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setActionError(
        err instanceof ApiError ? err.message : 'Не удалось изменить статус брони.',
      );
    } finally {
      setActionBusy(false);
    }
  }

  const isCompleting = pendingAction?.status === 'Completed';

  return (
    <section className="admin-section">
      <div className="panel-head">
        <div>
          <h2>Бронирования</h2>
          <p className="panel-sub">
            {loading ? 'Загружаем список…' : `Найдено: ${bookingsLabel(bookings.length)}`}
          </p>
        </div>
      </div>

      <form className="filter-grid" onSubmit={handleApply}>
        <div className="field">
          <label htmlFor="filter-from">Дата с</label>
          <input
            id="filter-from"
            type="date"
            value={filters.from}
            onChange={(event) => setFilters({ ...filters, from: event.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor="filter-to">Дата по</label>
          <input
            id="filter-to"
            type="date"
            value={filters.to}
            onChange={(event) => setFilters({ ...filters, to: event.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor="filter-status">Статус</label>
          <select
            id="filter-status"
            value={filters.status}
            onChange={(event) => setFilters({ ...filters, status: event.target.value })}
          >
            <option value="">Все статусы</option>
            <option value="Confirmed">Подтверждена</option>
            <option value="Completed">Завершена</option>
            <option value="Cancelled">Отменена</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="filter-zone">Зона</label>
          <select
            id="filter-zone"
            value={filters.zoneId}
            onChange={(event) => setFilters({ ...filters, zoneId: event.target.value })}
          >
            <option value="">Все зоны</option>
            {zones.map((zone) => (
              <option key={zone.id} value={zone.id}>
                {zone.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="filter-search">Поиск</label>
          <input
            id="filter-search"
            type="search"
            value={filters.search}
            onChange={(event) => setFilters({ ...filters, search: event.target.value })}
            placeholder="Имя, телефон или код"
          />
        </div>
        <div className="filter-actions">
          <button type="submit" className="btn btn-primary btn-sm" disabled={loading}>
            Применить
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleReset}>
            Сбросить
          </button>
        </div>
      </form>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      <div className="table-wrap">
        {loading && bookings.length === 0 ? (
          <div className="table-loading">Загружаем брони…</div>
        ) : bookings.length === 0 ? (
          <div className="table-loading">
            {error ? 'Не удалось загрузить данные.' : 'Брони не найдены. Попробуйте изменить фильтры.'}
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Дата и время</th>
                <th>Столик</th>
                <th>Гость</th>
                <th>Гостей</th>
                <th>Статус</th>
                <th>Код</th>
                <th className="align-right">Действия</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((booking) => (
                <tr key={booking.id}>
                  <td>
                    <div className="cell-strong">{formatDateShort(booking.date)}</div>
                    <div className="cell-sub">
                      {booking.startTime}–{booking.endTime} ·{' '}
                      {formatDuration(booking.durationMinutes)}
                    </div>
                  </td>
                  <td>
                    <div className="cell-strong">№{booking.tableNumber}</div>
                    <div className="cell-sub">{booking.zoneName}</div>
                  </td>
                  <td>
                    <div className="cell-strong">{booking.guestName}</div>
                    <div className="cell-sub">{booking.phone}</div>
                    {booking.comment && (
                      <div className="cell-comment" title={booking.comment}>
                        {booking.comment}
                      </div>
                    )}
                  </td>
                  <td>{guestsLabel(booking.guestsCount)}</td>
                  <td>
                    <StatusBadge status={booking.status} />
                  </td>
                  <td>
                    <code className="code-inline">{booking.code}</code>
                  </td>
                  <td className="align-right">
                    {booking.status === 'Confirmed' ? (
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn-success-outline btn-xs"
                          onClick={() => {
                            setActionError(null);
                            setPendingAction({ booking, status: 'Completed' });
                          }}
                        >
                          Завершить
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger-outline btn-xs"
                          onClick={() => {
                            setActionError(null);
                            setPendingAction({ booking, status: 'Cancelled' });
                          }}
                        >
                          Отменить
                        </button>
                      </div>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <ConfirmDialog
        open={pendingAction !== null}
        title={isCompleting ? 'Завершить бронь?' : 'Отменить бронь?'}
        message={
          pendingAction
            ? isCompleting
              ? `Отметить бронь ${pendingAction.booking.code} (${pendingAction.booking.guestName}, ${formatDateShort(pendingAction.booking.date)} в ${pendingAction.booking.startTime}) как завершённую? Гость посетил ресторан.`
              : `Отменить бронь ${pendingAction.booking.code} (${pendingAction.booking.guestName}, ${formatDateShort(pendingAction.booking.date)} в ${pendingAction.booking.startTime})? Столик снова станет доступен для бронирования.`
            : ''
        }
        confirmLabel={isCompleting ? 'Да, завершить' : 'Да, отменить'}
        cancelLabel="Назад"
        danger={!isCompleting}
        busy={actionBusy}
        error={actionError}
        onConfirm={() => void applyStatusChange()}
        onCancel={() => {
          if (!actionBusy) {
            setPendingAction(null);
          }
        }}
      />
    </section>
  );
}
