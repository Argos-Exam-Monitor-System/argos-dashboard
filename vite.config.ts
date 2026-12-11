import { configDefaults, defineConfig } from 'vitest/config'
import { loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  envDir: mode === 'e2e' ? false : undefined,
  build: mode === 'e2e' ? { outDir: 'dist-e2e' } : undefined,
  server:
    mode === 'e2e'
      ? {}
      : {
          proxy: {
            '/api/v1': {
              target: loadEnv(mode, process.cwd()).VITE_API_BASE_URL || 'http://127.0.0.1:8080',
              changeOrigin: true,
            },
          },
        },
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, 'src') },
  },
  test: {
    exclude: [
      ...configDefaults.exclude,
      '.stryker-tmp/**',
      'reports/mutation/**',
      'e2e/**',
      'e2e-results/**',
      'dist-e2e/**',
    ],
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.d.ts', 'src/test/**'],
      reporter: ['text', 'html'],
    },
  },
}))
