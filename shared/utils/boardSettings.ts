// shared/utils/boardSettings.ts
/**
 * ⚙️ Чистые функции работы с индивидуальными настройками доски.
 *
 * Используются и клиентом (стор досок, панель настроек), и сервером
 * (маппер досок, API настроек), и unit-тестами (tests/board-settings.test.ts).
 *
 * Модель хранения (как у персональных настроек — shared/utils/userSettings.ts):
 * - в БД (`boards.settings`) лежит `BoardSettingsPatch` — только переопределения
 *   от дефолтов;
 * - эффективные настройки = `normalizeBoardSettings(stored)`;
 * - канонический вид переопределений = `diffBoardSettings(effective)`;
 * - применение изменений = `applyBoardSettingsPatch(stored, patch)`.
 *
 * Fail-safe: неизвестные ключи и мусорные значения игнорируются (берётся дефолт).
 */
import {
  BOARD_NOTIFICATION_SETTING_BY_TYPE,
  BOARD_SETTINGS_DEFAULTS
} from '../constants/boardSettings'
import {
  BOARD_SETTINGS_SECTION_IDS,
  type BoardSettings,
  type BoardSettingsPatch,
  type BoardSettingsSectionId
} from '../types/boardSettings'

type UnknownRecord = Record<string, unknown>
type BoolRecord = Record<string, boolean>

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function pickBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

/**
 * Ключи-тумблеры каждой секции. Список выводится из дефолтов:
 * новая настройка добавляется ТОЛЬКО в `BOARD_SETTINGS_DEFAULTS` (+ zod-схему).
 */
const SECTION_KEYS: Record<BoardSettingsSectionId, string[]> = {
  notifications: Object.keys(BOARD_SETTINGS_DEFAULTS.notifications),
  subscriptions: Object.keys(BOARD_SETTINGS_DEFAULTS.subscriptions),
  behavior: Object.keys(BOARD_SETTINGS_DEFAULTS.behavior)
}

/** Дефолты секции как «плоский» словарь ключ → значение */
function defaultsOf(section: BoardSettingsSectionId): BoolRecord {
  return BOARD_SETTINGS_DEFAULTS[section] as unknown as BoolRecord
}

/** Секции настроек как «плоский» словарь (для обхода ключей без generics) */
function asFlat(settings: unknown): Record<string, BoolRecord> {
  return isRecord(settings) ? (settings as Record<string, BoolRecord>) : {}
}

/**
 * Эффективные настройки доски: дефолты + валидные сохранённые переопределения.
 * Любое неизвестное значение заменяется дефолтом (никогда не бросает).
 */
export function normalizeBoardSettings(raw: unknown): BoardSettings {
  const source = asFlat(raw)
  const result: Record<string, BoolRecord> = {}

  for (const section of BOARD_SETTINGS_SECTION_IDS) {
    const sectionSource = isRecord(source[section]) ? source[section] : {}
    const defaults = defaultsOf(section)
    const values: BoolRecord = {}
    for (const key of SECTION_KEYS[section]) {
      values[key] = pickBoolean(sectionSource[key], defaults[key] ?? false)
    }
    result[section] = values
  }

  return result as unknown as BoardSettings
}

/**
 * Переопределения относительно дефолтов — канонический вид для хранения в БД.
 * Значения, совпадающие с дефолтом, не сохраняются; пустые секции не создаются.
 */
export function diffBoardSettings(settings: BoardSettings): BoardSettingsPatch {
  const source = asFlat(settings)
  const patch: Record<string, BoolRecord> = {}

  for (const section of BOARD_SETTINGS_SECTION_IDS) {
    const defaults = defaultsOf(section)
    const values = isRecord(source[section]) ? source[section] : {}
    const sectionPatch: BoolRecord = {}
    for (const key of SECTION_KEYS[section]) {
      const value = pickBoolean(values[key], defaults[key] ?? false)
      if (value !== defaults[key]) sectionPatch[key] = value
    }
    if (Object.keys(sectionPatch).length > 0) patch[section] = sectionPatch
  }

  return patch as unknown as BoardSettingsPatch
}

/**
 * Применить патч к сохранённым переопределениям.
 *
 * Семантика патча:
 * - ключа нет / undefined — не менять;
 * - null у ключа или у всей секции — сбросить к дефолту;
 * - валидное значение — установить (совпало с дефолтом → переопределение снимается).
 *
 * Возвращает НОВЫЕ переопределения (канонический diff от дефолтов).
 *
 * `stored` — то, что лежит в БД (`boards.settings`), поэтому принимаем `unknown`:
 * мусор в JSON не должен ломать сохранение (нормализуется к дефолтам).
 */
export function applyBoardSettingsPatch(
  stored: unknown,
  patch: BoardSettingsPatch | null | undefined
): BoardSettingsPatch {
  const effective = asFlat(normalizeBoardSettings(stored))
  const next: Record<string, BoolRecord> = {}
  for (const section of BOARD_SETTINGS_SECTION_IDS) {
    next[section] = { ...(effective[section] ?? {}) }
  }

  const rawPatch: unknown = patch
  if (isRecord(rawPatch)) {
    for (const section of BOARD_SETTINGS_SECTION_IDS) {
      const sectionPatch = rawPatch[section]
      if (sectionPatch === undefined) continue

      const defaults = defaultsOf(section)
      if (sectionPatch === null) {
        next[section] = { ...defaults }
        continue
      }
      if (!isRecord(sectionPatch)) continue

      const target = next[section] ?? (next[section] = {})
      for (const key of SECTION_KEYS[section]) {
        const value = sectionPatch[key]
        if (value === undefined) continue
        if (value === null) {
          target[key] = defaults[key] ?? false
          continue
        }
        if (typeof value === 'boolean') target[key] = value
      }
    }
  }

  return diffBoardSettings(next as unknown as BoardSettings)
}

/**
 * Значение настройки по пути `секция.ключ` (для UI-реестра тумблеров).
 * Неизвестный путь → дефолт секции, а если и его нет — false.
 */
export function getBoardSettingsValue(
  settings: BoardSettings | null | undefined,
  path: string
): boolean {
  const [section, key] = path.split('.')
  if (!section || !key) return false
  const source = asFlat(settings ?? BOARD_SETTINGS_DEFAULTS)
  const values = source[section]
  if (!isRecord(values)) return false
  if (typeof values[key] === 'boolean') return values[key]
  const defaults = defaultsOf(section as BoardSettingsSectionId)
  return Boolean(defaults[key])
}

/** Есть ли у доски отличия от дефолтов (нужно для кнопки «Сбросить настройки») */
export function hasBoardSettingsDiff(settings: BoardSettings | null | undefined): boolean {
  return Object.keys(diffBoardSettings(normalizeBoardSettings(settings))).length > 0
}

/**
 * 🔔 Разрешено ли на доске уведомление этого типа (`board.*`).
 *
 * Гейт настроек доски «Уведомления по доске» (`notifications.*`):
 * выключенный тумблер запрещает создание события этого типа.
 * Неизвестный тип настройкой не управляется → `true` (fail-safe:
 * лучше лишнее уведомление, чем потерянное из-за нового типа).
 *
 * `settings` — сырое значение `boards.settings` (нормализуется внутри).
 */
export function isBoardNotificationEnabled(settings: unknown, type: string): boolean {
  const key = BOARD_NOTIFICATION_SETTING_BY_TYPE[type]
  if (!key) return true
  return normalizeBoardSettings(settings).notifications[key]
}
