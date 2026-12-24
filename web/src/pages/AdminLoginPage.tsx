import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, ApiError, auth } from '../api/client';
import { ArrowRightIcon } from '../components/Icons';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!username.trim() || !password) {
      setError('Введите логин и пароль.');
      return;
    }

    setLoading(true);
    try {
      const result = await api.login(username.trim(), password);
      auth.save(result.token, result.username);
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось выполнить вход.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page login-page">
      <div className="container login-container">
        <div className="card login-card">
          <h1>Вход для администратора</h1>

          <form className="form-stack" onSubmit={handleSubmit} noValidate>
            {error && (
              <div className="alert alert-error" role="alert">
                {error}
              </div>
            )}
            <div className="field">
              <label htmlFor="admin-username">Логин</label>
              <input
                id="admin-username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                autoComplete="username"
                placeholder="admin"
                autoFocus
                required
              />
            </div>
            <div className="field">
              <label htmlFor="admin-password">Пароль</label>
              <input
                id="admin-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                placeholder="••••••••"
                required
              />
            </div>
            <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
              {loading ? 'Входим…' : 'Войти'}
              {!loading && <ArrowRightIcon width={18} height={18} />}
            </button>
          </form>

          <Link to="/" className="back-link">
            ← Вернуться на сайт
          </Link>
        </div>
      </div>
    </div>
  );
}
