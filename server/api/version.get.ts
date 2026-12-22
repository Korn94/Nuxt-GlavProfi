// server/api/version.get.ts
/**
 * 🏷️ GET /api/version — метка текущей сборки (runtimeConfig.buildTime).
 *
 * Зачем: после деплоя у пользователя может быть открыта вкладка со старым
 * клиентским бандлом. `app/plugins/app-update.client.ts` периодически (и при
 * возврате во вкладку / переподключении сокета) сверяет запечённую в бандл
 * версию (runtimeConfig.public.buildVersion) с этим ответом и показывает
 * уведомление «Вышла новая версия сайта — Обновить».
 *
 * Публичный (без JWT): путь добавлен в PUBLIC_PATHS (server/middleware/auth.ts).
 * Кэш запрещён (routeRules '/api/**' + явный заголовок ниже): иначе браузер или
 * прокси отдавал бы старую метку и уведомление не появлялось.
 *
 * Ответ: { version: '2026-12-22T10:39:38.303Z' } (если метки нет — 'unknown').
 */
import { defineEventHandler, setResponseHeader } from 'h3'

export default defineEventHandler((event) => {
  const config = useRuntimeConfig(event)
  const version = typeof config.buildTime === 'string' && config.buildTime
    ? config.buildTime
    : 'unknown'

  setResponseHeader(event, 'Cache-Control', 'no-store')
  setResponseHeader(event, 'X-App-Version', version)

  return { version }
})
