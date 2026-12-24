// Расширение типов переменных окружения Vite (tsconfig уже подключает
// types: ["vite/client"], поэтому достаточно объявить свои переменные).
interface ImportMetaEnv {
  /** Публичный адрес backend (туннель Cloudflare) в production-сборке для GitHub Pages */
  readonly VITE_API_URL?: string;
}
