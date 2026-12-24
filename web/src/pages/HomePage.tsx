import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { api, ApiError } from '../api/client';
import type { BookingCriteria, RestaurantTable, Zone } from '../api/types';
import { BookingModal } from '../components/BookingModal';
import {
  ArrowRightIcon,
  CalendarIcon,
  ClockIcon,
  MapPinIcon,
  SearchIcon,
  UsersIcon,
} from '../components/Icons';
import {
  DURATION_OPTIONS,
  formatDateLong,
  formatDuration,
  getDefaultBookingSlot,
  guestsLabel,
  MAX_GUESTS,
  minutesToTime,
  startTimeOptionsForDuration,
  tablesLabel,
  toMinutes,
  todayString,
} from '../utils/format';

interface SearchResults {
  criteria: BookingCriteria;
  tables: RestaurantTable[];
}

const initialSlot = getDefaultBookingSlot();
const GUEST_OPTIONS = Array.from({ length: MAX_GUESTS }, (_, index) => index + 1);

export function HomePage() {
  const [zones, setZones] = useState<Zone[]>([]);
  const [date, setDate] = useState(initialSlot.date);
  const [startTime, setStartTime] = useState(initialSlot.startTime);
  const [duration, setDuration] = useState(120);
  const [guests, setGuests] = useState(2);
  const [zoneId, setZoneId] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [results, setResults] = useState<SearchResults | null>(null);
  const [selectedTable, setSelectedTable] = useState<RestaurantTable | null>(null);

  const startTimeOptions = useMemo(() => startTimeOptionsForDuration(duration), [duration]);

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
        // Список зон нужен только для фильтра — поиск работает и без него.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (results) {
      document.getElementById('results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [results]);

  async function fetchAvailable(criteria: BookingCriteria) {
    setSearching(true);
    setSearchError(null);
    try {
      const tables = await api.getAvailableTables({
        date: criteria.date,
        startTime: criteria.startTime,
        durationMinutes: criteria.durationMinutes,
        guests: criteria.guests,
        zoneId: criteria.zoneId ?? undefined,
      });
      setResults({ criteria, tables });
    } catch (error) {
      setSearchError(
        error instanceof ApiError ? error.message : 'Не удалось выполнить поиск. Попробуйте ещё раз.',
      );
      setResults(null);
    } finally {
      setSearching(false);
    }
  }

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void fetchAvailable({
      date,
      startTime,
      durationMinutes: duration,
      guests,
      zoneId: zoneId ? Number(zoneId) : null,
    });
  }

  function handleDurationChange(nextDuration: number) {
    setDuration(nextDuration);
    const options = startTimeOptionsForDuration(nextDuration);
    if (!options.includes(startTime)) {
      setStartTime(options[options.length - 1] ?? '19:00');
    }
  }

  function searchAllZones() {
    if (!results) {
      return;
    }
    setZoneId('');
    void fetchAvailable({ ...results.criteria, zoneId: null });
  }

  const criteria = results?.criteria ?? null;
  const resultEndTime =
    criteria ? minutesToTime(toMinutes(criteria.startTime) + criteria.durationMinutes) : '';
  const resultZoneName =
    criteria?.zoneId != null ? zones.find((zone) => zone.id === criteria.zoneId)?.name : undefined;

  return (
    <div className="page">
      <section className="hero">
        <div className="container hero-inner">
          <h1>Бронь столика в «Уютном дворе»</h1>
          <p>Ежедневно с 10:00 до 23:00 · бронирование бесплатно</p>
        </div>
      </section>

      <section className="container search-section">
        <form id="search-form" className="search-card" onSubmit={handleSearch} noValidate>
          <div className="search-grid">
            <div className="field">
              <label htmlFor="search-date">
                <CalendarIcon width={16} height={16} /> Дата
              </label>
              <input
                id="search-date"
                type="date"
                min={todayString()}
                value={date}
                onChange={(event) => setDate(event.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="search-time">
                <ClockIcon width={16} height={16} /> Время
              </label>
              <select
                id="search-time"
                value={startTime}
                onChange={(event) => setStartTime(event.target.value)}
              >
                {startTimeOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="search-duration">
                <ClockIcon width={16} height={16} /> Длительность
              </label>
              <select
                id="search-duration"
                value={duration}
                onChange={(event) => handleDurationChange(Number(event.target.value))}
              >
                {DURATION_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {formatDuration(option)}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="search-guests">
                <UsersIcon width={16} height={16} /> Гостей
              </label>
              <select
                id="search-guests"
                value={guests}
                onChange={(event) => setGuests(Number(event.target.value))}
              >
                {GUEST_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {guestsLabel(option)}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="search-zone">
                <MapPinIcon width={16} height={16} /> Зона
              </label>
              <select
                id="search-zone"
                value={zoneId}
                onChange={(event) => setZoneId(event.target.value)}
              >
                <option value="">Любая</option>
                {zones.map((zone) => (
                  <option key={zone.id} value={zone.id}>
                    {zone.name}
                  </option>
                ))}
              </select>
            </div>

            <button type="submit" className="btn btn-primary search-submit" disabled={searching}>
              <SearchIcon width={18} height={18} />
              {searching ? 'Ищем…' : 'Найти'}
            </button>
          </div>

          {searchError && (
            <div className="alert alert-error search-alert" role="alert">
              {searchError}
            </div>
          )}
        </form>
      </section>

      <section className="container results-section" id="results" aria-live="polite">
        {results && criteria ? (
          <>
            <div className="results-head">
              <h2>Свободные столики</h2>
              <div className="results-summary">
                <span className="results-count">{tablesLabel(results.tables.length)}</span>
                <span>
                  <CalendarIcon width={15} height={15} />
                  {formatDateLong(criteria.date, true)}
                </span>
                <span>
                  <ClockIcon width={15} height={15} />
                  {criteria.startTime}–{resultEndTime} ({formatDuration(criteria.durationMinutes)})
                </span>
                <span>
                  <UsersIcon width={15} height={15} />
                  {guestsLabel(criteria.guests)}
                </span>
                {resultZoneName && (
                  <span>
                    <MapPinIcon width={15} height={15} />
                    {resultZoneName}
                  </span>
                )}
              </div>
            </div>

            {results.tables.length > 0 ? (
              <div className="tables-grid">
                {results.tables.map((table) => (
                  <article className="table-card" key={table.id}>
                    <div className="table-card-top">
                      <span className="zone-chip">{table.zoneName}</span>
                      <span className="capacity-chip">
                        <UsersIcon width={15} height={15} /> до {guestsLabel(table.capacity)}
                      </span>
                    </div>
                    <h3>Столик №{table.number}</h3>
                    <button
                      type="button"
                      className="btn btn-primary btn-block"
                      onClick={() => setSelectedTable(table)}
                    >
                      Забронировать
                      <ArrowRightIcon width={18} height={18} />
                    </button>
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <div className="empty-state-icon">
                  <SearchIcon width={24} height={24} />
                </div>
                <h3>Свободных столиков нет</h3>
                <p>Попробуйте другое время или зону.</p>
                <div className="empty-state-actions">
                  {criteria.zoneId !== null && (
                    <button type="button" className="btn btn-primary btn-sm" onClick={searchAllZones}>
                      Искать во всех зонах
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() =>
                      document
                        .getElementById('search-form')
                        ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                    }
                  >
                    Изменить параметры
                  </button>
                </div>
              </div>
            )}
          </>
        ) : null}
      </section>

      {selectedTable && results && (
        <BookingModal
          key={`${selectedTable.id}-${results.criteria.date}-${results.criteria.startTime}-${results.criteria.durationMinutes}-${results.criteria.guests}`}
          table={selectedTable}
          criteria={results.criteria}
          onClose={() => setSelectedTable(null)}
        />
      )}
    </div>
  );
}
