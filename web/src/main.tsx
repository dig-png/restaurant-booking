import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './styles.css';
import './admin.css';

// Восстановление маршрута после редиректа 404.html на GitHub Pages
// (например, /restaurant-booking/?/admin/login → /restaurant-booking/admin/login).
if (window.location.search.startsWith('?/')) {
  const restored = window.location.search
    .slice(1)
    .split('&')
    .map((part) => part.replace(/~and~/g, '&'))
    .join('?');
  window.history.replaceState(
    null,
    '',
    `${window.location.pathname.slice(0, -1)}${restored}${window.location.hash}`,
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* basename: BASE_URL = '/' в dev, '/restaurant-booking/' в сборке для GitHub Pages */}
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
