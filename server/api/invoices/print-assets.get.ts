// server/api/invoices/print-assets.get.ts
/**
 * 🖊️ GET /api/invoices/print-assets — подпись и печать для печатной формы счёта.
 *
 * Картинки лежат в `server/assets/invoices/*.png` и в публичный доступ НЕ попадают
 * (наружу отдаётся только `public/`, а `server/assets` вшивается в серверный бандл
 * Nitro и по URL недоступен). Отдаём их только авторизованному администратору —
 * правило доступа `'/api/invoices'` в `server/middleware/auth.ts` покрывает и этот путь.
 *
 * Формат ответа — data URL (base64): страница печати подставляет их в `<img>`,
 * поэтому картинки попадают и в предпросмотр, и в печать/PDF без отдельного
 * запроса браузера (у `<img src="/api/...">` не было бы JWT-заголовка).
 *
 * @returns {{ signature: string | null, stamp: string | null }}
 */
import { defineEventHandler, setHeader } from 'h3'

const SIGNATURE_KEY = 'invoices/signature.png'
const STAMP_KEY = 'invoices/stamp.png'

/** Читает файл из server/assets и возвращает data URL (null, если файла нет) */
async function readAssetDataUrl(key: string, mime = 'image/png'): Promise<string | null> {
  try {
    const raw = await useStorage('assets:server').getItemRaw(key)
    if (!raw) return null

    const buffer = Buffer.isBuffer(raw) ? raw : Buffer.from(raw as Uint8Array)
    if (!buffer.length) return null

    return `data:${mime};base64,${buffer.toString('base64')}`
  } catch (error) {
    console.error(`[Invoices/PrintAssets] Не удалось прочитать ${key}:`, error)
    return null
  }
}

export default defineEventHandler(async (event) => {
  // Данные не публичные, но и не меняются от запроса к запросу — разрешаем приватный кэш
  setHeader(event, 'Cache-Control', 'private, max-age=3600')

  const [signature, stamp] = await Promise.all([
    readAssetDataUrl(SIGNATURE_KEY),
    readAssetDataUrl(STAMP_KEY),
  ])

  return { signature, stamp }
})
