import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { serviceWorker } from './build/serviceWorker';

export default defineConfig({
  // Relative URLs: the build runs from any path (GitHub Pages serves it under /<repo>/).
  // Safe because there is one page and routing is by hash (ADR 0004).
  base: './',
  plugins: [react(), tailwindcss(), serviceWorker()],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    coverage: {
      provider: 'v8',
      include: ['src/domain/**', 'src/application/**'],
      exclude: ['**/__tests__/**', 'src/application/ports/**'],
      thresholds: { lines: 90 },
    },
  },
});
