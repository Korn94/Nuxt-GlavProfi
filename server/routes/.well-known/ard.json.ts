// server/routes/.well-known/ard.json.ts
/**
 * 🤖 /.well-known/ard.json — ARD-каталог (Agentic Resource Discovery).
 *
 * Основной адрес манифеста по ARD §5.1: его проверяет Lighthouse (аудит
 * `ard-schema`), PageSpeed Insights и реестры ИИ-агентов.
 *
 * ⚠️ Файл называется БЕЗ суффикса `.get.ts` — тогда роут обрабатывает и GET, и HEAD
 * (как server/routes/llms.txt.ts).
 * ⚠️ Nitro сканирует `server/routes` с `dot: true`, поэтому каталог `.well-known`
 * подхватывается, а `.json` не считается суффиксом метода (suffixRegex знает
 * только get/post/put/…). Содержимое — server/utils/aiCatalog.ts.
 */
import { defineEventHandler } from 'h3'
import { sendAiCatalog } from '../../utils/aiCatalog'

export default defineEventHandler(event => sendAiCatalog(event))
