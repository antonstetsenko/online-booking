import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // npm run dev сразу показывает правки интерфейса, а данные берёт у запущенного сервиса.
  server: { proxy: { '/api': 'http://localhost:3000' } },
});
