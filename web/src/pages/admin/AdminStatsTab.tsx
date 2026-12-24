import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError } from '../../api/client';
import type { Stats } from '../../api/types';
import {
  addDays,
  bookingsLabel,
  formatDateLong,
  formatDayMonth,
  guestsLabel,
  todayString,
} from '../../utils/format';

interface AdminStatsTabProps {
  onUnauthorized: () => void;
}

export function AdminStatsTab({ onUnauthorized }: AdminStatsTabProps) {
  const today = todayString();
  const defaultFrom = addDays(today, -29);

  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(today);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadStats(fromValue: string, toValue: string) {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getStats({ from: fromValue, to: toValue });
      setStats(data);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof ApiError ? err.message : 'Не удалось загрузить статистику.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    api
      .getStats({ from: defaultFrom, to: today })
      .then((data) => {
        if (!cancelled) {
          setStats(data);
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
        setError(err instanceof ApiError ? err.message : 'Не удалось загрузить статистику.');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [defaultFrom, today, onUnauthorized]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!from || !to) {
      setError('Укажите начало и конец периода.');
      return;
    }
    if (from > to) {
      setError('Дата начала периода не может быть позже даты окончания.');
      return;
    }
    void loadStats(from, to);
  }

  const maxTotal = stats ? Math.max(...stats.byDay.map((day) => day.total), 1) : 1;
  const maxTableBookings = stats
    ? Math.max(...stats.topTables.map((table) => table.bookingsCount), 1)
    : 1;
  const maxZoneBookings = stats
    ? Math.max(...stats.byZone.map((zone) => zone.bookingsCount), 1)
    : 1;

  return (
    <section className="admin-section">
      <div className="panel-head">
        <div>
          <h2>Статистика броней</h2>
          <p className="panel-sub">
            {stats
              ? `Период: ${formatDateLong(stats.from)} — ${formatDateLong(stats.to)}`
              : 'Выберите период и нажмите «Показать»'}
          </p>
        </div>
      </div>

      <form className="filter-grid" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="stats-from">Дата с</label>
          <input
            id="stats-from"
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="stats-to">Дата по</label>
          <input
            id="stats-to"
            type="date"
            value={to}
            onChange={(event) => setTo(event.target.value)}
          />
        </div>
        <div className="filter-actions">
          <button type="submit" className="btn btn-primary btn-sm" disabled={loading}>
            Показать
          </button>
        </div>
      </form>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      {loading && !stats ? (
        <div className="table-loading">Загружаем статистику…</div>
      ) : stats ? (
        <div className="stats-content">
          <div className="stats-cards">
            <div className="stat-card">
              <span>Всего броней</span>
              <strong>{stats.totalBookings}</strong>
              <small>за выбранный период</small>
            </div>
            <div className="stat-card accent-gold">
              <span>Подтверждено</span>
              <strong>{stats.confirmed}</strong>
              <small>статус «Подтверждена»</small>
            </div>
            <div className="stat-card accent-green">
              <span>Завершено</span>
              <strong>{stats.completed}</strong>
              <small>статус «Завершена»</small>
            </div>
            <div className="stat-card accent-red">
              <span>Отменено</span>
              <strong>{stats.cancelled}</strong>
              <small>статус «Отменена»</small>
            </div>
            <div className="stat-card">
              <span>Гостей</span>
              <strong>{stats.totalGuests}</strong>
              <small>без учёта отменённых</small>
            </div>
          </div>

          <div className="stats-card">
            <div className="stats-card-head">
              <h3>Динамика броней по дням</h3>
              <div className="chart-legend">
                <span className="legend-item">
                  <span className="legend-dot completed" /> Завершённые
                </span>
                <span className="legend-item">
                  <span className="legend-dot confirmed" /> Подтверждённые
                </span>
                <span className="legend-item">
                  <span className="legend-dot cancelled" /> Отменённые
                </span>
              </div>
            </div>
            {stats.byDay.length === 0 ? (
              <div className="stats-empty">
                За выбранный период броней нет. Измените период или оформите бронь на главной
                странице.
              </div>
            ) : (
              <div className="chart-scroll">
                <div className="chart">
                  {stats.byDay.map((day) => (
                    <div
                      className="chart-col"
                      key={day.date}
                      title={`${formatDateLong(day.date)}: всего ${day.total}, завершено ${day.completed}, подтверждено ${day.confirmed}, отменено ${day.cancelled}`}
                    >
                      <div className="chart-bar-area">
                        <div
                          className="chart-bar"
                          style={{ height: `${Math.max((day.total / maxTotal) * 100, 6)}%` }}
                        >
                          {day.completed > 0 && (
                            <span className="seg seg-completed" style={{ flexGrow: day.completed }} />
                          )}
                          {day.confirmed > 0 && (
                            <span
                              className="seg seg-confirmed"
                              style={{ flexGrow: day.confirmed }}
                            />
                          )}
                          {day.cancelled > 0 && (
                            <span
                              className="seg seg-cancelled"
                              style={{ flexGrow: day.cancelled }}
                            />
                          )}
                        </div>
                      </div>
                      <span className="chart-total">{day.total}</span>
                      <span className="chart-label">{formatDayMonth(day.date)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="stats-grid">
            <div className="stats-card">
              <h3>Популярные столики</h3>
              {stats.topTables.length === 0 ? (
                <div className="stats-empty">За выбранный период данных пока нет.</div>
              ) : (
                <div className="rank-list">
                  {stats.topTables.map((table, index) => (
                    <div className="rank-item" key={table.tableId}>
                      <div className="rank-row">
                        <span className="rank-name">
                          {index + 1}. Столик №{table.number}
                          <small>{table.zoneName}</small>
                        </span>
                        <span className="rank-value">
                          {bookingsLabel(table.bookingsCount)} · {guestsLabel(table.guests)}
                        </span>
                      </div>
                      <div className="rank-bar">
                        <span
                          style={{
                            width: `${(table.bookingsCount / maxTableBookings) * 100}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="stats-card">
              <h3>Брони по зонам</h3>
              {stats.byZone.length === 0 ? (
                <div className="stats-empty">За выбранный период данных пока нет.</div>
              ) : (
                <div className="rank-list">
                  {stats.byZone.map((zone) => (
                    <div className="rank-item" key={zone.zoneId}>
                      <div className="rank-row">
                        <span className="rank-name">{zone.zoneName}</span>
                        <span className="rank-value">
                          {bookingsLabel(zone.bookingsCount)} · {guestsLabel(zone.guests)}
                        </span>
                      </div>
                      <div className="rank-bar">
                        <span
                          style={{ width: `${(zone.bookingsCount / maxZoneBookings) * 100}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
