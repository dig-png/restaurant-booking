import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, auth } from '../api/client';
import {
  CalendarIcon,
  ChartIcon,
  LayersIcon,
  LogOutIcon,
  TableIcon,
} from '../components/Icons';
import { AdminBookingsTab } from './admin/AdminBookingsTab';
import { AdminTablesTab } from './admin/AdminTablesTab';
import { AdminZonesTab } from './admin/AdminZonesTab';
import { AdminStatsTab } from './admin/AdminStatsTab';

type AdminTab = 'bookings' | 'tables' | 'zones' | 'stats';

const TABS: { id: AdminTab; label: string; icon: ReactNode }[] = [
  { id: 'bookings', label: 'Брони', icon: <CalendarIcon width={18} height={18} /> },
  { id: 'tables', label: 'Столики', icon: <TableIcon width={18} height={18} /> },
  { id: 'zones', label: 'Зоны', icon: <LayersIcon width={18} height={18} /> },
  { id: 'stats', label: 'Статистика', icon: <ChartIcon width={18} height={18} /> },
];

export function AdminPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const tab: AdminTab =
    requestedTab === 'tables' || requestedTab === 'zones' || requestedTab === 'stats'
      ? requestedTab
      : 'bookings';

  const [username, setUsername] = useState(auth.getUsername());
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    if (!auth.getToken()) {
      navigate('/admin/login', { replace: true });
      return;
    }

    let cancelled = false;
    api
      .me()
      .then((info) => {
        if (!cancelled) {
          setUsername(info.username);
          setChecking(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          auth.clear();
          navigate('/admin/login', { replace: true });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [navigate]);

  const handleUnauthorized = useCallback(() => {
    auth.clear();
    navigate('/admin/login', { replace: true });
  }, [navigate]);

  function handleLogout() {
    auth.clear();
    navigate('/admin/login', { replace: true });
  }

  function setTab(nextTab: AdminTab) {
    setSearchParams({ tab: nextTab }, { replace: true });
  }

  if (checking) {
    return (
      <div className="page admin-page">
        <div className="container">
          <div className="admin-loading">Проверяем доступ…</div>
        </div>
      </div>
    );
  }

  return (
    <div className="page admin-page">
      <section className="admin-hero">
        <div className="container admin-hero-inner">
          <h1>Админ-панель</h1>
          <div className="admin-user">
            <span>{username}</span>
            <button type="button" className="btn btn-light-outline btn-sm" onClick={handleLogout}>
              <LogOutIcon width={16} height={16} />
              Выйти
            </button>
          </div>
        </div>
      </section>

      <div className="container admin-content">
        <div className="admin-tabs" role="tablist" aria-label="Разделы админ-панели">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`admin-tab${tab === item.id ? ' active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>

        <div className="admin-panel" role="tabpanel">
          {tab === 'bookings' && <AdminBookingsTab onUnauthorized={handleUnauthorized} />}
          {tab === 'tables' && <AdminTablesTab onUnauthorized={handleUnauthorized} />}
          {tab === 'zones' && <AdminZonesTab onUnauthorized={handleUnauthorized} />}
          {tab === 'stats' && <AdminStatsTab onUnauthorized={handleUnauthorized} />}
        </div>
      </div>
    </div>
  );
}
