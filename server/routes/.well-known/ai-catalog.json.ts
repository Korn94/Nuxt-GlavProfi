// server/routes/.well-known/ai-catalog.json.ts
/**
 * 🤖 /.well-known/ai-catalog.json — legacy-путь ARD-каталога.
 *
 * ARD v0.91 считает `ai-catalog.json` предшественником `ard.json`, но текущая
 * версия PageSpeed Insights ищет именно этот путь и сообщает
 * «Недействительная схема (ai-catalog.json)». Отдаём тот же документ, что и
 * `/.well-known/ard.json` (единый источник — server/utils/aiCatalog.ts).
 *
 * ⚠️ Имя без `.get.ts`, чтобы работал и HEAD.
 */
import { defineEventHandler } from 'h3'
import { sendAiCatalog } from '../../utils/aiCatalog'

export default defineEventHandler(event => sendAiCatalog(event))
