import { Link, NavLink } from 'react-router-dom';

export function Header() {
  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link to="/" className="brand" aria-label="Уютный двор — на главную">
          <span className="brand-mark">УД</span>
          <span className="brand-text">Уютный двор</span>
        </Link>
        <nav className="main-nav" aria-label="Основная навигация">
          <NavLink to="/" end className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            Бронирование
          </NavLink>
          <NavLink
            to="/my-booking"
            className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
          >
            Моя бронь
          </NavLink>
          <NavLink
            to="/admin"
            className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
          >
            Администратору
          </NavLink>
        </nav>
      </div>
    </header>
  );
}
