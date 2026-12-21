// vitest.config.ts
import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

/**
 * Unit-тесты серверной логики (права доступа, финансовый контур, санитайзеры).
 * Запуск: `npm run test` (vitest run).
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    globals: false
  },
  resolve: {
    alias: {
      'shared': fileURLToPath(new URL('./shared', import.meta.url)),
      '~': fileURLToPath(new URL('./app', import.meta.url)),
      '@': fileURLToPath(new URL('./app', import.meta.url)),
      'stores': fileURLToPath(new URL('./stores', import.meta.url)),
      'services': fileURLToPath(new URL('./services', import.meta.url))
    }
  }
})
