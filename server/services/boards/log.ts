// server/services/boards/log.ts
/**
 * 🕘 Журнал изменений досок: запись событий, выборка с фильтрами, очистка.
 *
 * Пишется из `service.ts` после успешной мутации (`recordBoardEvent`).
 * Читается ручкой `GET /api/boards/:id/log` (`listBoardLog`).
 *
 * ⚠️ Политика «без шума» (что НЕ пишем):
 * - PATCH без фактических изменений (пустой diff);
 * - перестановка колонок и подзадач, перетасовка задач ВНУТРИ колонки;
 * - пересчёт `completedDate` при смене типа колонки (одна запись на колонку).
 *
 * ⚠️ Ошибка записи журнала НЕ должна ломать мутацию: `recordBoardEvent`
 * ловит исключение, пишет предупреждение и возвращает null.
 */
import { and, desc, eq, gte, like, lte, sql } from 'drizzle-orm'
import { db } from '../../db'
import { boardsLog } from '../../db/schema'
import { formatMySQLDate } from '../../utils/sessions'
import { normalizeListLimit, normalizeListOffset } from '../../utils/pagination'
import {
  BOARD_LOG_ENTITIES,
  BOARD_LOG_RETENTION_DAYS,
  type BoardLogAction,
  type BoardLogEntity
} from 'shared/constants/boardLog'
import { BOARD_LOG_QUERY_LIMITS } from 'shared/types/boardLog'
import type {
  BoardLogActorDto,
  BoardLogEntryDto,
  BoardLogEntityCounts,
  BoardLogFieldChange,
  BoardLogListQuery,
  BoardLogListResponse
} from 'shared/types/boardLog'
import { normalizeBoardDayKey } from 'shared/utils/boardTaskDates'
import { toIso } from './mappers'

type BoardLogRow = typeof boardsLog.$inferSelect

/** Автор события (кто совершил мутацию): id + имя для снимка */
export interface BoardActor {
  id: number
  name?: string | null
}

/** Что записать в журнал */
export interface RecordBoardEventInput {
  boardId: number
  /** Задача, к которой относится событие (для «Истории задачи») */
  taskId?: number | null
  entity: BoardLogEntity
  entityId?: number | null
  /** Снимок названия сущности («Задача «Заливка полов»») */
  entityTitle?: string | null
  action: BoardLogAction
  changes?: BoardLogFieldChange[] | null
}

function truncate(value: string | null | undefined, max: number): string | null {
  const text = (value ?? '').trim()
  if (!text) return null
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`
}

/** Строка журнала → DTO (даты в ISO, JSON-diff в массив) */
export function mapBoardLogRow(row: BoardLogRow): BoardLogEntryDto {
  const changes = Array.isArray(row.changes) ? (row.changes as BoardLogFieldChange[]) : []
  const actorId = row.actorId != null ? Number(row.actorId) : null
  const actorName = (row.actorName ?? '').trim()

  return {
    id: row.id,
    boardId: Number(row.boardId),
    taskId: row.taskId != null ? Number(row.taskId) : null,
    entity: row.entity as BoardLogEntity,
    entityId: row.entityId != null ? Number(row.entityId) : null,
    entityTitle: row.entityTitle ?? null,
    action: row.action as BoardLogAction,
    actor: actorId || actorName ? { id: actorId, name: actorName || 'Пользователь' } : null,
    changes: changes
      .filter(change => change && typeof change.field === 'string')
      .map(change => ({
        field: change.field,
        from: change.from ?? null,
        to: change.to ?? null
      })),
    createdAt: toIso(row.createdAt) ?? new Date().toISOString()
  }
}

// ============================================
// ✍️ ЗАПИСЬ
// ============================================

/**
 * Записать событие в журнал доски.
 * Возвращает id записи (нужен как источник dedupe-ключа уведомлений) или null.
 */
export async function recordBoardEvent(
  actor: BoardActor | null | undefined,
  input: RecordBoardEventInput
): Promise<number | null> {
  try {
    const actorId = Number(actor?.id)
    const values = {
      boardId: input.boardId,
      taskId: input.taskId ?? null,
      entity: input.entity,
      entityId: input.entityId ?? null,
      entityTitle: truncate(input.entityTitle, 255),
      action: input.action,
      actorId: Number.isInteger(actorId) && actorId > 0 ? actorId : null,
      actorName: truncate(actor?.name, 255),
      changes: input.changes ?? [],
      createdAt: formatMySQLDate(new Date())
    }
    const [result] = await db.insert(boardsLog).values(values)
    return Number((result as any)?.insertId) || null
  } catch (error) {
    console.warn('[Boards] ⚠️ Не удалось записать событие журнала:', error)
    return null
  }
}

// ============================================
// 📖 ВЫБОРКА
// ============================================

/** Граница периода для DATETIME-колонки: день → его начало/конец */
function periodBorder(value: string | null | undefined, edge: 'start' | 'end'): string | null {
  const day = normalizeBoardDayKey(value)
  if (!day) return null
  return edge === 'start' ? `${day} 00:00:00` : `${day} 23:59:59`
}

/**
 * Условия выборки. Фасеты (счётчики сущностей, список авторов) строятся
 * с «исключением собственного фильтра»: выбрав сущность «Задачи», пользователь
 * должен продолжать видеть, что в колонках тоже есть записи.
 */
function buildLogConditions(
  boardId: number,
  query: BoardLogListQuery,
  options: { entity?: boolean; action?: boolean; actor?: boolean } = {}
): ReturnType<typeof and>[] {
  const conditions: ReturnType<typeof and>[] = [eq(boardsLog.boardId, boardId)]

  if (query.taskId) conditions.push(eq(boardsLog.taskId, query.taskId))
  if (options.entity && query.entity) conditions.push(eq(boardsLog.entity, query.entity))
  if (options.action && query.action) conditions.push(eq(boardsLog.action, query.action))
  if (options.actor && query.actorId) conditions.push(eq(boardsLog.actorId, query.actorId))

  const from = periodBorder(query.from, 'start')
  if (from) conditions.push(gte(boardsLog.createdAt, from))
  const to = periodBorder(query.to, 'end')
  if (to) conditions.push(lte(boardsLog.createdAt, to))

  const search = (query.q ?? '').trim()
  if (search) {
    // Экранируем служебные символы LIKE, чтобы «%» в поиске не превращался в «всё»
    const escaped = search.replace(/([%_\\])/g, '\\$1')
    conditions.push(like(boardsLog.entityTitle, `%${escaped}%`))
  }

  return conditions
}

function emptyEntityCounts(): BoardLogEntityCounts {
  const counts = {} as BoardLogEntityCounts
  for (const entity of BOARD_LOG_ENTITIES) counts[entity] = 0
  return counts
}

/** Лента журнала доски с фильтрами, фасетами и пагинацией */
export async function listBoardLog(
  boardId: number,
  query: BoardLogListQuery = {}
): Promise<BoardLogListResponse> {
  const limit = normalizeListLimit(
    query.limit,
    BOARD_LOG_QUERY_LIMITS.pageSize,
    BOARD_LOG_QUERY_LIMITS.maxPageSize
  )
  const offset = normalizeListOffset(query.offset)

  const listConditions = buildLogConditions(boardId, query, {
    entity: true,
    action: true,
    actor: true
  })
  const countsConditions = buildLogConditions(boardId, query, { action: true, actor: true })

  const [rows, totalRows, countRows, actorRows] = await Promise.all([
    db
      .select()
      .from(boardsLog)
      .where(and(...listConditions))
      .orderBy(desc(boardsLog.createdAt), desc(boardsLog.id))
      .limit(limit)
      .offset(offset),
    db
      .select({ total: sql<number>`COUNT(*)` })
      .from(boardsLog)
      .where(and(...listConditions)),
    db
      .select({ entity: boardsLog.entity, total: sql<number>`COUNT(*)` })
      .from(boardsLog)
      .where(and(...countsConditions))
      .groupBy(boardsLog.entity),
    db
      .select({ actorId: boardsLog.actorId, actorName: boardsLog.actorName })
      .from(boardsLog)
      .where(
        and(
          ...buildLogConditions(boardId, query, { entity: true, action: true }),
          sql`${boardsLog.actorId} IS NOT NULL`
        )
      )
      .groupBy(boardsLog.actorId, boardsLog.actorName)
  ])

  const total = Number(totalRows[0]?.total) || 0
  const items = rows.map(mapBoardLogRow)

  const entityCounts = emptyEntityCounts()
  for (const row of countRows) {
    if (row.entity in entityCounts) {
      entityCounts[row.entity as BoardLogEntity] = Number(row.total) || 0
    }
  }

  const actors: BoardLogActorDto[] = actorRows
    .filter(row => row.actorId != null)
    .map(row => ({
      id: Number(row.actorId),
      name: (row.actorName ?? '').trim() || `Пользователь #${row.actorId}`
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'))

  return {
    items,
    total,
    hasMore: offset + items.length < total,
    actors,
    entityCounts
  }
}

// ============================================
// 🧹 ГИГИЕНА
// ============================================

/** Удалить записи журнала старше N дней (дневная очистка) */
export async function cleanupOldBoardLog(
  olderThanDays: number = BOARD_LOG_RETENTION_DAYS
): Promise<number> {
  const border = formatMySQLDate(new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000))
  const result = await db.delete(boardsLog).where(lte(boardsLog.createdAt, border))
  return Number((result as any)?.[0]?.affectedRows ?? 0)
}
