// shared/types/boardLog.ts
/**
 * 🕘 Контракт журнала изменений досок задач (таблица `boards_log`).
 *
 * Сервер: `server/services/boards/log.ts` (запись + чтение), `logDiff.ts` (сборка diff'ов).
 * Ручка: `GET /api/boards/:id/log` (право `boards:view`).
 * Клиент: `app/composables/boards/useBoardLog.ts`, `Boards/BoardLogDrawer.vue` / `TaskLog.vue`.
 *
 * ⚠️ Значения `from`/`to` в `changes` — УЖЕ человекочитаемые строки (сервер
 * форматирует приоритет, даты, имена, колонки), поэтому журнал не ломается
 * после удаления/переименования сущностей, а клиент ничего не пересчитывает.
 */
import { z } from 'zod'
import {
  BOARD_LOG_ACTIONS,
  BOARD_LOG_ENTITIES,
  BOARD_LOG_MAX_PAGE_SIZE,
  BOARD_LOG_PAGE_SIZE,
  BOARD_LOG_SNIPPET_MAX,
  type BoardLogAction,
  type BoardLogEntity
} from '../constants/boardLog'

export const BoardLogEntitySchema = z.enum(BOARD_LOG_ENTITIES)
export const BoardLogActionSchema = z.enum(BOARD_LOG_ACTIONS)

/** Одно изменение поля: «было → стало» (значения — готовые строки) */
export interface BoardLogFieldChange {
  /** Ключ поля, подпись — BOARD_LOG_FIELD_LABELS[field] */
  field: string
  from: string | null
  to: string | null
}

/** Автор события (снимок имени на момент события; null — пользователя удалили) */
export interface BoardLogActorRef {
  id: number | null
  name: string
}

/** Запись журнала в ответах API */
export interface BoardLogEntryDto {
  id: number
  boardId: number
  /** Задача, к которой относится событие (для «Истории задачи» и перехода) */
  taskId: number | null
  entity: BoardLogEntity
  entityId: number | null
  /** Снимок названия сущности на момент события («Задача «Заливка полов»») */
  entityTitle: string | null
  action: BoardLogAction
  actor: BoardLogActorRef | null
  changes: BoardLogFieldChange[]
  createdAt: string
}

/** Автор для фильтра «Автор» (уникальные авторы в выборке) */
export interface BoardLogActorDto {
  id: number
  name: string
}

/** Счётчики записей по сущностям (для чипов-фильтров) */
export type BoardLogEntityCounts = Record<BoardLogEntity, number>

/** GET /api/boards/:id/log */
export interface BoardLogListResponse {
  items: BoardLogEntryDto[]
  total: number
  hasMore: boolean
  /** Авторы, встречающиеся в выборке (фильтр «Автор») */
  actors: BoardLogActorDto[]
  /** Сколько записей по каждой сущности (без учёта фильтра по сущности) */
  entityCounts: BoardLogEntityCounts
}

/** Параметры выборки журнала (query-строка GET /api/boards/:id/log) */
export interface BoardLogListQuery {
  entity?: BoardLogEntity | null
  action?: BoardLogAction | null
  actorId?: number | null
  taskId?: number | null
  /** Начало периода — день или datetime ('YYYY-MM-DD' / ISO) */
  from?: string | null
  /** Конец периода — день или datetime */
  to?: string | null
  /** Поиск по названию сущности (entityTitle) */
  q?: string | null
  limit?: number
  offset?: number
}

/** Лимиты выборки журнала (сервер приводит к ним любой запрос) */
export const BOARD_LOG_QUERY_LIMITS = {
  pageSize: BOARD_LOG_PAGE_SIZE,
  maxPageSize: BOARD_LOG_MAX_PAGE_SIZE,
  /** Максимальная длина поисковой строки */
  queryMax: BOARD_LOG_SNIPPET_MAX
} as const
