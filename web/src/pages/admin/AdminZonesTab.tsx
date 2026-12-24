import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError } from '../../api/client';
import type { Zone } from '../../api/types';
import { EditIcon, PlusIcon, TrashIcon } from '../../components/Icons';
import { ConfirmDialog, Modal } from '../../components/Modal';
import { pluralize } from '../../utils/format';

interface AdminZonesTabProps {
  onUnauthorized: () => void;
}

export function AdminZonesTab({ onUnauthorized }: AdminZonesTabProps) {
  const [zones, setZones] = useState<Zone[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Zone | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Zone | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function loadZones() {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getZones();
      setZones(data);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof ApiError ? err.message : 'Не удалось загрузить зоны.');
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
        setError(err instanceof ApiError ? err.message : 'Не удалось загрузить зоны.');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [onUnauthorized]);

  function openCreate() {
    setEditing(null);
    setName('');
    setDescription('');
    setFormError(null);
    setFormOpen(true);
  }

  function openEdit(zone: Zone) {
    setEditing(zone);
    setName(zone.name);
    setDescription(zone.description ?? '');
    setFormError(null);
    setFormOpen(true);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    if (name.trim().length < 2) {
      setFormError('Название зоны должно содержать минимум 2 символа.');
      return;
    }

    const payload = {
      name: name.trim(),
      description: description.trim() || undefined,
    };

    setSaving(true);
    try {
      if (editing) {
        await api.updateZone(editing.id, payload);
      } else {
        await api.createZone(payload);
      }
      setFormOpen(false);
      await loadZones();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setFormError(err instanceof ApiError ? err.message : 'Не удалось сохранить зону.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) {
      return;
    }
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await api.deleteZone(deleteTarget.id);
      setDeleteTarget(null);
      await loadZones();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setDeleteError(err instanceof ApiError ? err.message : 'Не удалось удалить зону.');
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <section className="admin-section">
      <div className="panel-head">
        <div>
          <h2>Зоны ресторана</h2>
          <p className="panel-sub">
            {loading
              ? 'Загружаем список…'
              : `Зон: ${zones.length}. Зону с активными или архивными столиками удалить нельзя.`}
          </p>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
          <PlusIcon width={18} height={18} />
          Добавить зону
        </button>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      <div className="table-wrap">
        {loading && zones.length === 0 ? (
          <div className="table-loading">Загружаем зоны…</div>
        ) : zones.length === 0 ? (
          <div className="table-loading">Зон пока нет. Добавьте первую зону.</div>
        ) : (
          <table className="data-table data-table-compact">
            <thead>
              <tr>
                <th>Название</th>
                <th>Описание</th>
                <th>Активных столиков</th>
                <th className="align-right">Действия</th>
              </tr>
            </thead>
            <tbody>
              {zones.map((zone) => (
                <tr key={zone.id}>
                  <td>
                    <div className="cell-strong">{zone.name}</div>
                  </td>
                  <td>{zone.description ?? <span className="muted">—</span>}</td>
                  <td>
                    {zone.tablesCount}{' '}
                    {pluralize(zone.tablesCount, 'столик', 'столика', 'столиков')}
                  </td>
                  <td className="align-right">
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        onClick={() => openEdit(zone)}
                      >
                        <EditIcon width={15} height={15} />
                        Изменить
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger-ghost btn-xs"
                        onClick={() => {
                          setDeleteError(null);
                          setDeleteTarget(zone);
                        }}
                      >
                        <TrashIcon width={15} height={15} />
                        Удалить
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Modal
        open={formOpen}
        title={editing ? 'Изменить зону' : 'Новая зона'}
        subtitle={
          editing
            ? 'Обновите название или описание зоны'
            : 'Зона появится в фильтре на странице бронирования'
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
          <div className="field">
            <label htmlFor="zone-name">Название</label>
            <input
              id="zone-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Например, Летняя терраса"
              maxLength={60}
              autoFocus
              required
            />
          </div>
          <div className="field">
            <label htmlFor="zone-description">
              Описание <span className="optional">необязательно</span>
            </label>
            <textarea
              id="zone-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={3}
              maxLength={200}
              placeholder="Коротко расскажите гостям об атмосфере зоны"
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
              {saving ? 'Сохраняем…' : editing ? 'Сохранить изменения' : 'Добавить зону'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Удалить зону?"
        message={
          deleteTarget
            ? `Зона «${deleteTarget.name}» будет удалена. Это возможно только при отсутствии столиков в этой зоне.`
            : ''
        }
        confirmLabel="Удалить зону"
        cancelLabel="Назад"
        danger
        busy={deleteBusy}
        error={deleteError}
        onConfirm={() => void handleDelete()}
        onCancel={() => {
          if (!deleteBusy) {
            setDeleteTarget(null);
          }
        }}
      />
    </section>
  );
}
