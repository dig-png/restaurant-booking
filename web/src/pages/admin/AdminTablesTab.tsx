import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError } from '../../api/client';
import type { RestaurantTable, Zone } from '../../api/types';
import {
  ArchiveIcon,
  EditIcon,
  MapPinIcon,
  PlusIcon,
  RestoreIcon,
  UsersIcon,
} from '../../components/Icons';
import { ConfirmDialog, Modal } from '../../components/Modal';
import { tablesLabel } from '../../utils/format';

interface AdminTablesTabProps {
  onUnauthorized: () => void;
}

interface TableForm {
  number: string;
  capacity: string;
  zoneId: string;
  description: string;
}

const MAX_CAPACITY = 20;

export function AdminTablesTab({ onUnauthorized }: AdminTablesTabProps) {
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RestaurantTable | null>(null);
  const [form, setForm] = useState<TableForm>({
    number: '',
    capacity: '4',
    zoneId: '',
    description: '',
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<RestaurantTable | null>(null);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [restoringId, setRestoringId] = useState<number | null>(null);

  async function loadAll() {
    setLoading(true);
    setError(null);
    try {
      const [tablesData, zonesData] = await Promise.all([
        api.getAdminTables(),
        api.getZones(),
      ]);
      setTables(tablesData);
      setZones(zonesData);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof ApiError ? err.message : 'Не удалось загрузить столики.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.getAdminTables(), api.getZones()])
      .then(([tablesData, zonesData]) => {
        if (!cancelled) {
          setTables(tablesData);
          setZones(zonesData);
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
        setError(err instanceof ApiError ? err.message : 'Не удалось загрузить столики.');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [onUnauthorized]);

  function openCreate() {
    if (zones.length === 0) {
      setError('Сначала создайте хотя бы одну зону во вкладке «Зоны», затем добавьте столик.');
      return;
    }
    const nextNumber = Math.min(
      tables.reduce((max, table) => Math.max(max, table.number), 0) + 1,
      999,
    );
    setEditing(null);
    setForm({
      number: String(nextNumber),
      capacity: '4',
      zoneId: String(zones[0]?.id ?? ''),
      description: '',
    });
    setFormError(null);
    setFormOpen(true);
  }

  function openEdit(table: RestaurantTable) {
    setEditing(table);
    setForm({
      number: String(table.number),
      capacity: String(table.capacity),
      zoneId: String(table.zoneId),
      description: table.description ?? '',
    });
    setFormError(null);
    setFormOpen(true);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const number = Number(form.number);
    const capacity = Number(form.capacity);
    const zoneId = Number(form.zoneId);

    if (!Number.isInteger(number) || number < 1 || number > 999) {
      setFormError('Номер столика должен быть целым числом от 1 до 999.');
      return;
    }
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > MAX_CAPACITY) {
      setFormError(`Вместимость должна быть целым числом от 1 до ${MAX_CAPACITY}.`);
      return;
    }
    if (!zoneId) {
      setFormError('Выберите зону.');
      return;
    }

    const payload = {
      number,
      capacity,
      zoneId,
      description: form.description.trim() || undefined,
    };

    setSaving(true);
    try {
      if (editing) {
        await api.updateTable(editing.id, payload);
      } else {
        await api.createTable(payload);
      }
      setFormOpen(false);
      await loadAll();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setFormError(err instanceof ApiError ? err.message : 'Не удалось сохранить столик.');
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive() {
    if (!archiveTarget) {
      return;
    }
    setArchiveBusy(true);
    setArchiveError(null);
    try {
      await api.archiveTable(archiveTarget.id);
      setArchiveTarget(null);
      await loadAll();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setArchiveError(err instanceof ApiError ? err.message : 'Не удалось убрать столик в архив.');
    } finally {
      setArchiveBusy(false);
    }
  }

  async function handleRestore(table: RestaurantTable) {
    setRestoringId(table.id);
    setError(null);
    try {
      await api.restoreTable(table.id);
      await loadAll();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof ApiError ? err.message : 'Не удалось восстановить столик.');
    } finally {
      setRestoringId(null);
    }
  }

  const activeCount = tables.filter((table) => table.isActive).length;

  return (
    <section className="admin-section">
      <div className="panel-head">
        <div>
          <h2>Столики</h2>
          <p className="panel-sub">
            {loading
              ? 'Загружаем список…'
              : `${tablesLabel(activeCount)} активных · всего ${tables.length} (включая архивные)`}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={openCreate}
          disabled={loading}
        >
          <PlusIcon width={18} height={18} />
          Добавить столик
        </button>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      {loading && tables.length === 0 ? (
        <div className="table-loading">Загружаем столики…</div>
      ) : tables.length === 0 ? (
        <div className="empty-state">
          <h3>Столиков пока нет</h3>
          <p>Добавьте первый столик, чтобы гости могли бронировать места.</p>
        </div>
      ) : (
        <div className="admin-tables-grid">
          {tables.map((table) => (
            <article
              key={table.id}
              className={`admin-table-card${table.isActive ? '' : ' is-archived'}`}
            >
              <div className="admin-table-top">
                <div>
                  <span className="eyebrow">{table.zoneName}</span>
                  <h3>Столик №{table.number}</h3>
                </div>
                {table.isActive ? (
                  <span className="chip chip-green">Активен</span>
                ) : (
                  <span className="chip chip-gray">В архиве</span>
                )}
              </div>
              <div className="admin-table-meta">
                <span>
                  <UsersIcon width={16} height={16} /> до {table.capacity}{' '}
                  {table.capacity === 1 ? 'гостя' : 'гостей'}
                </span>
                <span>
                  <MapPinIcon width={16} height={16} />
                  {table.description ?? 'Без описания'}
                </span>
              </div>
              <div className="admin-table-actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => openEdit(table)}
                >
                  <EditIcon width={16} height={16} />
                  Изменить
                </button>
                {table.isActive ? (
                  <button
                    type="button"
                    className="btn btn-danger-ghost btn-sm"
                    onClick={() => {
                      setArchiveError(null);
                      setArchiveTarget(table);
                    }}
                  >
                    <ArchiveIcon width={16} height={16} />
                    В архив
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => void handleRestore(table)}
                    disabled={restoringId === table.id}
                  >
                    <RestoreIcon width={16} height={16} />
                    {restoringId === table.id ? 'Восстанавливаем…' : 'Восстановить'}
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={formOpen}
        title={editing ? `Столик №${editing.number}` : 'Новый столик'}
        subtitle={
          editing
            ? 'Измените параметры столика и сохраните изменения'
            : 'Укажите номер, зону и вместимость столика'
        }
        onClose={() => {
          if (!saving) {
            setFormOpen(false);
          }
        }}
      >
        <form className="form-stack" onSubmit={handleSave} noValidate>
          {formError && (
            <div className="alert alert-error" role="alert">
              {formError}
            </div>
          )}
          <div className="form-row-2">
            <div className="field">
              <label htmlFor="table-number">Номер столика</label>
              <input
                id="table-number"
                type="number"
                min={1}
                max={999}
                value={form.number}
                onChange={(event) => setForm({ ...form, number: event.target.value })}
                required
                autoFocus
              />
            </div>
            <div className="field">
              <label htmlFor="table-capacity">Вместимость, гостей</label>
              <input
                id="table-capacity"
                type="number"
                min={1}
                max={MAX_CAPACITY}
                value={form.capacity}
                onChange={(event) => setForm({ ...form, capacity: event.target.value })}
                required
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="table-zone">Зона</label>
            <select
              id="table-zone"
              value={form.zoneId}
              onChange={(event) => setForm({ ...form, zoneId: event.target.value })}
              required
            >
              {zones.map((zone) => (
                <option key={zone.id} value={zone.id}>
                  {zone.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="table-description">
              Описание <span className="optional">необязательно</span>
            </label>
            <input
              id="table-description"
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              placeholder="Например, у окна или у камина"
              maxLength={200}
            />
          </div>
          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setFormOpen(false)}
              disabled={saving}
            >
              Отмена
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Сохраняем…' : editing ? 'Сохранить изменения' : 'Добавить столик'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={archiveTarget !== null}
        title="Убрать столик в архив?"
        message={
          archiveTarget
            ? `Столик №${archiveTarget.number} (${archiveTarget.zoneName}) перестанет показываться гостям и не будет доступен для новых броней. История броней сохранится, столик можно будет восстановить.`
            : ''
        }
        confirmLabel="Убрать в архив"
        cancelLabel="Назад"
        danger
        busy={archiveBusy}
        error={archiveError}
        onConfirm={() => void handleArchive()}
        onCancel={() => {
          if (!archiveBusy) {
            setArchiveTarget(null);
          }
        }}
      />
    </section>
  );
}
