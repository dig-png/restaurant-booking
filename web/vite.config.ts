import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [react()],
  // GitHub Pages отдаёт сайт из подпапки /restaurant-booking/
  base: command === 'build' ? '/restaurant-booking/' : '/',
  build: {
    // Стабильные имена файлов без хеша: GitHub Pages кеширует index.html на 10 минут,
    // и после деплоя закешированный index.html не должен ссылаться на удалённые
    // хешированные файлы (иначе 404 на JS и пустая страница). С именами
    // /assets/index.js и /assets/index.css старый index.html всегда находит рабочий бандл.
    rolldownOptions: {
      output: {
        entryFileNames: 'assets/[name].js',
        chunkFileNames: 'assets/[name].js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://localhost:5080',
        changeOrigin: true,
      },
    },
  },
}))
