// scripts/prune-old-chunks.mjs
/**
 * 🧹 Чистка устаревших чанков на сервере (вызывается из deploy.sh после перезапуска).
 *
 * Зачем: deploy.sh больше НЕ удаляет старые чанки сразу (rsync protect-фильтры
 * `P /public/_nuxt/***` и `P /server/chunks/***`) — иначе открытые вкладки со
 * старым HTML/SPA ловят 404 на `_nuxt/*.js`, а старый процесс в окне
 * rsync → pm2 reload может не найти свой серверный чанк. Но копиться им тоже
 * нельзя: этот скрипт удаляет чанк, только когда он отсутствует в текущей сборке
 * и прошло больше grace-срока с момента, когда он впервые перестал быть нужен.
 *
 * ⚠️ Почему не `find -mtime +7`: неизменившийся чанк rsync не перезаписывает,
 * у него остаётся старая mtime — и он был бы удалён, хотя текущая сборка на
 * него всё ещё ссылается. Поэтому ведём маркер «когда файл впервые выбыл»
 * (`.deploy-obsolete-chunks.json` в корне проекта на сервере — ВНЕ `.output`,
 * чтобы rsync --delete-after его не сносил).
 *
 * Запуск (скрипт передаётся по stdin, как scripts/post-deploy-check.mjs):
 *   cd REMOTE_DIR && APP_KEEP_LIST=.deploy-keep.txt node --input-type=module - < scripts/prune-old-chunks.mjs
 *
 * Env:
 *   APP_KEEP_LIST        — файл со списком файлов текущей сборки
 *                          (пути относительно `.output`, через «/», по строке на файл)
 *   APP_UI_GRACE_DAYS    — сколько дней хранить выбывшие чанки public/_nuxt (по умолчанию 7)
 *   APP_SRV_GRACE_HOURS  — сколько часов хранить выбывшие server/chunks (по умолчанию 12)
 */
import { readFile, writeFile, readdir, unlink, rename } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** Префиксы областей (пути относительно `.output`), которые чистим. */
export const AREA_PREFIXES = ['public/_nuxt/', 'server/chunks/']

/**
 * Карта «область → grace-срок в мс».
 * UI-чанки (`_nuxt`) нужны открытым вкладкам — храним дни.
 * Серверные чанки нужны только старому процессу до перезапуска и для отката —
 * храним часы (каждая сборка добавляет ~46 МБ).
 */
export function buildGraceMap({ uiGraceDays = 7, srvGraceHours = 12 } = {}) {
  const uiDays = Number.isFinite(Number(uiGraceDays)) ? Number(uiGraceDays) : 7
  const srvHours = Number.isFinite(Number(srvGraceHours)) ? Number(srvGraceHours) : 12

  return {
    'public/_nuxt/': Math.max(0, uiDays) * 24 * 60 * 60 * 1000,
    'server/chunks/': Math.max(0, srvHours) * 60 * 60 * 1000
  }
}

/**
 * Чистая функция: что удалить / пометить / вернуть (без файловой системы — под тесты).
 *
 * @param {object} params
 * @param {Iterable<string>} params.keep  — файлы текущей сборки (пути от `.output`)
 * @param {Iterable<string>} params.files — файлы, реально лежащие на сервере в областях
 * @param {Record<string, string>} params.marks — прошлый маркер: путь → ISO «когда выбыл»
 * @param {number} params.now — текущее время (мс)
 * @param {Record<string, number>} params.graceMap — область → grace-срок (мс)
 * @returns {{ kept: string[], toDelete: string[], toMark: string[], restored: string[], nextMarks: Record<string, string> }}
 */
export function computePrunePlan({ keep, files, marks = {}, now, graceMap }) {
  const keepSet = keep instanceof Set ? keep : new Set(keep || [])
  const present = new Set(files || [])
  const nextMarks = { ...(marks || {}) }
  const kept = []
  const toDelete = []
  const toMark = []
  const restored = []

  // Маркеры файлов, которых уже нет на диске, — прочь (мусор в JSON не копим)
  for (const rel of Object.keys(nextMarks)) {
    if (!present.has(rel)) delete nextMarks[rel]
  }

  for (const rel of present) {
    // Файл есть в текущей сборке → он нужен, grace-срок не идёт
    if (keepSet.has(rel)) {
      kept.push(rel)
      if (nextMarks[rel]) {
        delete nextMarks[rel]
        restored.push(rel)
      }
      continue
    }

    const area = AREA_PREFIXES.find((prefix) => rel.startsWith(prefix))
    if (!area) {
      // Вне отслеживаемых областей — не наше дело, не трогаем
      kept.push(rel)
      continue
    }

    const graceMs = Number(graceMap?.[area] ?? 0)
    const markedAt = nextMarks[rel] ? Date.parse(nextMarks[rel]) : Number.NaN

    if (!Number.isFinite(markedAt)) {
      // Впервые выбыл из сборки — запускаем grace-отсчёт
      nextMarks[rel] = new Date(now).toISOString()
      toMark.push(rel)
      continue
    }

    if (now - markedAt >= graceMs) {
      toDelete.push(rel)
      delete nextMarks[rel]
    }
  }

  return { kept, toDelete, toMark, restored, nextMarks }
}

// ============================================
// ФАЙЛОВАЯ ЧАСТЬ (только для запуска на сервере)
// ============================================

/** Путь из списка → единый вид: «/», без ведущих «./» и «/». */
function normalizeRel(filePath) {
  return String(filePath || '')
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/^\/+/, '')
    .trim()
}

/** Список файлов текущей сборки (передан с локальной машины). */
async function readKeepList(filePath) {
  const raw = await readFile(filePath, 'utf8')
  return raw
    .split(/\r?\n/)
    .map(normalizeRel)
    .filter(Boolean)
}

/** Рекурсивный обход каталога области: возвращает пути относительно `.output`. */
async function walkFiles(root, areaPrefix) {
  const areaDir = path.join(root, '.output', areaPrefix.replace(/\/$/, ''))
  const result = []

  async function walk(dir, relPrefix) {
    let entries
    try {
      entries = await readdir(dir, { withFileTypes: true })
    } catch (error) {
      if (error?.code === 'ENOENT') return
      throw error
    }

    for (const entry of entries) {
      const rel = `${relPrefix}${entry.name}`
      if (entry.isDirectory()) {
        await walk(path.join(dir, entry.name), `${rel}/`)
      } else if (entry.isFile()) {
        result.push(rel)
      }
    }
  }

  await walk(areaDir, areaPrefix)
  return result
}

async function readMarks(filePath) {
  try {
    const parsed = JSON.parse(await readFile(filePath, 'utf8'))
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
    return {}
  } catch {
    // Файла нет / битый JSON — начинаем маркер с нуля (файлы получат новый срок)
    return {}
  }
}

/** Атомарная запись маркера (tmp + rename), чтобы обрыв не оставил полфайла. */
async function writeMarks(filePath, marks) {
  const tmpPath = `${filePath}.tmp`
  await writeFile(tmpPath, JSON.stringify(marks, null, 2), 'utf8')
  await rename(tmpPath, filePath)
}

// ============================================
// CLI
// ============================================

async function main() {
  const root = process.cwd()
  const keepListPath = path.resolve(root, process.env.APP_KEEP_LIST || '.deploy-keep.txt')
  const markerPath = path.join(root, '.deploy-obsolete-chunks.json')

  const graceMap = buildGraceMap({
    uiGraceDays: process.env.APP_UI_GRACE_DAYS ?? 7,
    srvGraceHours: process.env.APP_SRV_GRACE_HOURS ?? 12
  })

  const keep = await readKeepList(keepListPath)

  const files = []
  for (const area of AREA_PREFIXES) {
    files.push(...await walkFiles(root, area))
  }

  const marks = await readMarks(markerPath)
  const now = Date.now()
  const plan = computePrunePlan({ keep, files, marks, now, graceMap })

  let deleted = 0
  for (const rel of plan.toDelete) {
    try {
      await unlink(path.join(root, '.output', rel))
      deleted++
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        console.warn(`[PruneChunks] ⚠️ Не удалось удалить ${rel}:`, error?.message || error)
      }
    }
  }

  await writeMarks(markerPath, plan.nextMarks)
  // Временный файл со списком сборки больше не нужен
  await unlink(keepListPath).catch(() => {})

  console.log(
    `[PruneChunks] ✅ Файлов в сборке: ${keep.length}, на сервере: ${files.length}; ` +
    `оставлено: ${plan.kept.length}, помечено выбывшими: ${plan.toMark.length}, ` +
    `удалено по сроку: ${deleted}, вернулось в сборку: ${plan.restored.length}`
  )

  if (plan.toDelete.length && deleted < plan.toDelete.length) {
    throw new Error(`удалено ${deleted} из ${plan.toDelete.length} устаревших чанков`)
  }
}

// Скрипт приходит по stdin (`node --input-type=module -`, тогда argv[1] === '-')
// либо запускается напрямую по пути. При импорте из тестов main() не выполняется.
const entryArg = process.argv[1]
const isStdinRun = entryArg === '-'
const isDirectRun = (() => {
  if (!entryArg) return false
  try {
    return path.resolve(entryArg) === fileURLToPath(import.meta.url)
  } catch {
    return false
  }
})()

if (isStdinRun || isDirectRun) {
  main().catch((error) => {
    console.error('[PruneChunks] ❌ Ошибка:', error)
    process.exitCode = 1
  })
}
