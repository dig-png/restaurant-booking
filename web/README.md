# «Уютный двор» — фронтенд

SPA для сервиса бронирования столиков ресторана «Уютный двор»: React 19 + TypeScript + Vite.
Подробное описание проекта, правил бронирования и API — в [корневом README](../README.md).

## Запуск

```powershell
npm install
npm run dev
```

Дев-сервер поднимается на `http://localhost:5173` и проксирует запросы `/api/*` на backend
`http://localhost:5080` (см. `vite.config.ts`). Backend должен быть запущен отдельно.

## Скрипты

- `npm run dev` — запуск дев-сервера с HMR;
- `npm run build` — проверка типов и production-сборка в `dist/`;
- `npm run preview` — предпросмотр собранной версии;
- `npm run lint` — линтер Oxlint.

## GitHub Pages

Production-сборка публикуется workflow `.github/workflows/deploy.yml` при пуше
в `main`; сайт живёт в подпапке `/restaurant-booking/`, поэтому в конфиге Vite
установлен условный `base`. Редирект для глубоких маршрутов SPA — в
`public/404.html` (восстановление URL — в `main.tsx`). Backend на Pages не
выносится: для данных нужен локально запущенный API.

## Структура `src`

- `api/` — типы DTO и HTTP-клиент (`client.ts`), работа с токеном администратора;
- `components/` — шапка, модальные окна, диалог подтверждения, форма брони, иконки;
- `pages/` — главная, «Моя бронь», вход администратора и панель администратора (`pages/admin/*`);
- `utils/format.ts` — форматирование дат и времени, склонения, статусы, слоты времени;
- `styles.css`, `admin.css` — собственные стили без внешних UI-библиотек.
