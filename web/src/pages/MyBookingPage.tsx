import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import type { Booking } from '../api/types';
import { ConfirmDialog } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { CalendarIcon, ClockIcon, SearchIcon, UsersIcon } from '../components/Icons';
import {
  canCancelBooking,
  formatDateLong,
  formatDuration,
  guestsLabel,
} from '../utils/format';

interface LocationState {
  code?: string;
  phone?: string;
}

export function MyBookingPage() {
  const location = useLocation();
  const initial = (location.state as LocationState | null) ?? null;

  const [code, setCode] = useState(initial?.code ?? '');
  const [phone, setPhone] = useState(initial?.phone ?? '');
  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const autoLookupStarted = useRef(false);

  async function lookup(codeValue: string, phoneValue: string) {
    setLoading(true);
    setError(null);
    setNotice(null);
    setBooking(null);
    try {
      const result = await api.lookupBooking(codeValue.trim(), phoneValue.trim());
      setBooking(result);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Не удалось найти бронь. Попробуйте ещё раз.',
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!autoLookupStarted.current && initial?.code && initial?.phone) {
      autoLookupStarted.current = true;
      void lookup(initial.code, initial.phone);
    }
    // Автопоиск выполняется только один раз при переходе со страницы бронирования.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!code.trim() || !phone.trim()) {
      setError('Введите код брони и телефон.');
      return;
    }
    void lookup(code, phone);
  }

  async function confirmCancel() {
    if (!booking) {
      return;
    }
    setCancelling(true);
    setCancelError(null);
    try {
      const updated = await api.cancelBooking(booking.code, phone);
      setBooking(updated);
      setCancelOpen(false);
      setNotice('Бронь отменена. Будем рады видеть вас в другой раз!');
    } catch (err) {
      setCancelError(err instanceof ApiError ? err.message : 'Не удалось отменить бронь.');
    } finally {
      setCancelling(false);
    }
  }

  return (
    <div className="page">
      <section className="page-hero">
        <div className="container">
          <h1>Моя бронь</h1>
          <p>Код и телефон — найдём бронь или отменим её.</p>
        </div>
      </section>

      <section className="container narrow-section">
        <form className="card form-stack" onSubmit={handleSubmit} noValidate>
          <div className="form-row-2">
            <div className="field">
              <label htmlFor="lookup-code">Код брони</label>
              <input
                id="lookup-code"
                value={code}
                onChange={(event) => setCode(event.target.value.toUpperCase())}
                placeholder="Например, ABC123"
                maxLength={12}
                autoComplete="off"
                autoFocus={!initial?.code}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="lookup-phone">Телефон</label>
              <input
                id="lookup-phone"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="+7 (900) 123-45-67"
                maxLength={30}
                inputMode="tel"
                autoComplete="tel"
                required
              />
            </div>
          </div>

          {error && (
            <div className="alert alert-error" role="alert">
              {error}
            </div>
          )}

          <button type="submit" className="btn btn-primary" disabled={loading}>
            <SearchIcon width={18} height={18} />
            {loading ? 'Ищем…' : 'Найти бронь'}
          </button>
        </form>

        {notice && (
          <div className="alert alert-success" role="status">
            {notice}
          </div>
        )}

        {loading && (
          <div className="card booking-loading">
            <span className="spinner" aria-hidden="true" />
            Загружаем данные брони…
          </div>
        )}

        {booking && !loading && (
          <article
            className={`card booking-card${booking.status === 'Cancelled' ? ' is-cancelled' : ''}`}
          >
            <div className="booking-card-head">
              <div>
                <span className="eyebrow">Код брони</span>
                <div className="booking-code">{booking.code}</div>
              </div>
              <StatusBadge status={booking.status} />
            </div>

            <div className="booking-main">
              <div className="booking-table-badge">
                <span>Столик</span>
                <strong>№{booking.tableNumber}</strong>
                <em>{booking.zoneName}</em>
              </div>
              <div className="booking-info">
                <div className="info-row">
                  <CalendarIcon width={18} height={18} />
                  <div>
                    <span>Дата</span>
                    <strong>{formatDateLong(booking.date, true)}</strong>
                  </div>
                </div>
                <div className="info-row">
                  <ClockIcon width={18} height={18} />
                  <div>
                    <span>Время</span>
                    <strong>
                      {booking.startTime}–{booking.endTime} ·{' '}
                      {formatDuration(booking.durationMinutes)}
                    </strong>
                  </div>
                </div>
                <div className="info-row">
                  <UsersIcon width={18} height={18} />
                  <div>
                    <span>Гостей</span>
                    <strong>{guestsLabel(booking.guestsCount)}</strong>
                  </div>
                </div>
              </div>
            </div>

            <div className="booking-guest">
              <div>
                <span>Гость</span>
                <strong>{booking.guestName}</strong>
              </div>
              <div>
                <span>Телефон</span>
                <strong>{booking.phone}</strong>
              </div>
              {booking.email && (
                <div>
                  <span>Email</span>
                  <strong>{booking.email}</strong>
                </div>
              )}
            </div>

            {booking.comment && (
              <div className="booking-comment">
                <span>Комментарий</span>
                <p>{booking.comment}</p>
              </div>
            )}

            {booking.status === 'Confirmed' && (
              <div className="booking-actions">
                {canCancelBooking(booking) ? (
                  <button
                    type="button"
                    className="btn btn-danger-outline"
                    onClick={() => {
                      setCancelError(null);
                      setCancelOpen(true);
                    }}
                  >
                    Отменить бронь
                  </button>
                ) : (
                  <p className="muted">
                    Бронь уже началась — чтобы отменить её, обратитесь к администратору ресторана.
                  </p>
                )}
              </div>
            )}
          </article>
        )}
      </section>

      <ConfirmDialog
        open={cancelOpen}
        title="Отменить бронь?"
        message={
          booking
            ? `Бронь ${booking.code} на ${formatDateLong(booking.date)} в ${booking.startTime} будет отменена. Столик снова станет доступен другим гостям.`
            : ''
        }
        confirmLabel="Да, отменить бронь"
        cancelLabel="Оставить бронь"
        danger
        busy={cancelling}
        error={cancelError}
        onConfirm={() => void confirmCancel()}
        onCancel={() => {
          if (!cancelling) {
            setCancelOpen(false);
          }
        }}
      />
    </div>
  );
}
