// server/plugins/llms-warmup.ts
/**
 * 🔥 Прогрев llms-документов при старте Nitro.
 *
 * Зачем: Lighthouse и PageSpeed Insights скачивают `/llms.txt` с таймаутом 2 с
 * (`core/gather/fetcher.js` → `fetchResource`). После деплоя / `pm2 reload` кэш
 * пуст, и первый запрос раньше ждал сборку из БД — при медленном MySQL это
 * давало «Timed out fetching resource». Прогрев убирает ожидание из первого
 * внешнего запроса; страховка на случай совсем медленной БД — быстрый снимок
 * без цен в `getLlmsContentForRequest()`.
 *
 * ⚠️ Ошибки внутри уже логируются, плагин ничего не роняет и не блокирует старт.
 * В dev прогрев не нужен: там первый запрос обслуживается тем же бюджетом.
 */
import { defineNitroPlugin } from 'nitropack/runtime/plugin'
import { warmLlmsContent } from '../utils/llmsContent'

export default defineNitroPlugin(() => {
  if (process.env.NODE_ENV !== 'production') return

  void warmLlmsContent()
})
