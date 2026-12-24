import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import type { Booking, BookingCriteria, CreateBookingPayload, RestaurantTable } from '../api/types';
import {
  ArrowRightIcon,
  CalendarIcon,
  CheckCircleIcon,
  ClockIcon,
  CopyIcon,
  MapPinIcon,
  UsersIcon,
} from './Icons';
import { Modal } from './Modal';
import {
  formatDateLong,
  formatDuration,
  guestsLabel,
  minutesToTime,
  toMinutes,
} from '../utils/format';

interface BookingModalProps {
  table: RestaurantTable;
  criteria: BookingCriteria;
  onClose: () => void;
}

export function BookingModal({ table, criteria, onClose }: BookingModalProps) {
  const navigate = useNavigate();
  const [guestName, setGuestName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [copied, setCopied] = useState(false);

  const endTime = minutesToTime(toMinutes(criteria.startTime) + criteria.durationMinutes);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedName = guestName.trim();
    const trimmedPhone = phone.trim();
    if (trimmedName.length < 2) {
      setError('Укажите имя гостя (минимум 2 символа).');
      return;
    }
    if (trimmedPhone.replace(/\D/g, '').length < 10) {
      setError('Укажите телефон — не менее 10 цифр.');
      return;
    }

    const payload: CreateBookingPayload = {
      tableId: table.id,
      date: criteria.date,
      startTime: criteria.startTime,
      durationMinutes: criteria.durationMinutes,
      guestsCount: criteria.guests,
      guestName: trimmedName,
      phone: trimmedPhone,
      email: email.trim() || undefined,
      comment: comment.trim() || undefined,
    };

    setSubmitting(true);
    try {
      const created = await api.createBooking(payload);
      setBooking(created);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось создать бронь. Попробуйте ещё раз.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopy() {
    if (!booking) {
      return;
    }
    try {
      await navigator.clipboard.writeText(booking.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Буфер обмена недоступен — код можно переписать вручную.
    }
  }

  function goToMyBooking() {
    if (!booking) {
      return;
    }
    onClose();
    navigate('/my-booking', { state: { code: booking.code, phone: booking.phone } });
  }

  return (
    <Modal
      open
      title={booking ? 'Бронь подтверждена' : 'Бронирование столика'}
      subtitle={booking ? undefined : 'Укажите имя и телефон'}
      onClose={onClose}
    >
      {booking ? (
        <div className="booking-success">
          <div className="success-icon">
            <CheckCircleIcon width={44} height={44} />
          </div>
          <h3>Столик забронирован!</h3>
          <p className="success-lead">
            Ждём вас {formatDateLong(booking.date, true)} в {booking.startTime}.
          </p>

          <div className="code-box">
            <span>Код брони</span>
            <strong>{booking.code}</strong>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void handleCopy()}>
              <CopyIcon width={16} height={16} />
              {copied ? 'Скопировано' : 'Копировать'}
            </button>
          </div>

          <dl className="summary-list">
            <div>
              <dt>Дата</dt>
              <dd>{formatDateLong(booking.date, true)}</dd>
            </div>
            <div>
              <dt>Время</dt>
              <dd>
                {booking.startTime}–{booking.endTime} · {formatDuration(booking.durationMinutes)}
              </dd>
            </div>
            <div>
              <dt>Столик</dt>
              <dd>
                №{booking.tableNumber} · {booking.zoneName}
              </dd>
            </div>
            <div>
              <dt>Гостей</dt>
              <dd>{guestsLabel(booking.guestsCount)}</dd>
            </div>
            <div>
              <dt>Гость</dt>
              <dd>{booking.guestName}</dd>
            </div>
            <div>
              <dt>Телефон</dt>
              <dd>{booking.phone}</dd>
            </div>
          </dl>

          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Закрыть
            </button>
            <button type="button" className="btn btn-primary" onClick={goToMyBooking}>
              Перейти к моей брони
              <ArrowRightIcon width={18} height={18} />
            </button>
          </div>
        </div>
      ) : (
        <form className="form-stack" onSubmit={handleSubmit} noValidate>
          <div className="booking-summary">
            <div className="summary-row">
              <CalendarIcon width={18} height={18} />
              <span>{formatDateLong(criteria.date, true)}</span>
            </div>
            <div className="summary-row">
              <ClockIcon width={18} height={18} />
              <span>
                {criteria.startTime}–{endTime} · {formatDuration(criteria.durationMinutes)}
              </span>
            </div>
            <div className="summary-row">
              <UsersIcon width={18} height={18} />
              <span>{guestsLabel(criteria.guests)}</span>
            </div>
            <div className="summary-row">
              <MapPinIcon width={18} height={18} />
              <span>
                Столик №{table.number} · {table.zoneName}
              </span>
            </div>
          </div>

          {error && (
            <div className="alert alert-error" role="alert">
              {error}
            </div>
          )}

          <div className="field">
            <label htmlFor="booking-name">
              Имя и фамилия <span className="required">*</span>
            </label>
            <input
              id="booking-name"
              value={guestName}
              onChange={(event) => setGuestName(event.target.value)}
              placeholder="Например, Анна Смирнова"
              maxLength={100}
              autoComplete="name"
              autoFocus
              required
            />
          </div>

          <div className="field">
            <label htmlFor="booking-phone">
              Телефон <span className="required">*</span>
            </label>
            <input
              id="booking-phone"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="+7 (900) 123-45-67"
              maxLength={30}
              inputMode="tel"
              autoComplete="tel"
              required
            />
          </div>

          <div className="field">
            <label htmlFor="booking-email">
              Email <span className="optional">необязательно</span>
            </label>
            <input
              id="booking-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="anna@example.com"
              maxLength={120}
              autoComplete="email"
            />
          </div>

          <div className="field">
            <label htmlFor="booking-comment">
              Комментарий <span className="optional">необязательно</span>
            </label>
            <textarea
              id="booking-comment"
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              rows={3}
              maxLength={500}
              placeholder="Например, столик у окна или нужен детский стул"
            />
          </div>

          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={submitting}>
              Отмена
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Бронируем…' : 'Подтвердить бронь'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
