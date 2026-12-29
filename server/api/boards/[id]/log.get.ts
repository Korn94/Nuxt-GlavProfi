// server/api/boards/[id]/log.get.ts
/**
 * 🕘 GET /api/boards/:id/log — журнал изменений доски (лента + фасеты).
 *
 * ⚠️ Доступ: право boards:view (см. server/middleware/auth.ts → '/api/boards')
 *
 * @query entity?   task|column|board|subtask|comment
 * @query action?   created|updated|moved|completed|reopened|assigned|deleted|commented
 * @query actorId?  фильтр по автору
 * @query taskId?   история одной задачи
 * @query from/to?  период ('YYYY-MM-DD' или datetime)
 * @query q?        поиск по названию сущности (entityTitle)
 * @query limit?    размер страницы (по умолчанию 50, максимум 200)
 * @query offset?   смещение
 *
 * @returns BoardLogListResponse { items, total, hasMore, actors, entityCounts }
 */
import { createError, getQuery } from 'h3'
import { defineApi } from '../../../utils/defineApi'
import { parseBoardParam, parseBoardQueryId } from '../../../utils/boardsHttp'
import { normalizeListLimit, normalizeListOffset } from '../../../utils/pagination'
import type { BoardLogAction, BoardLogEntity } from 'shared/constants/boardLog'
import { BOARD_LOG_ACTIONS, BOARD_LOG_ENTITIES } from 'shared/constants/boardLog'
import { BOARD_LOG_QUERY_LIMITS } from 'shared/types/boardLog'
import type { BoardLogListQuery } from 'shared/types/boardLog'
import { getBoardLog } from '../../../services/boards/service'

/** Строковый query-параметр (первое значение массива) */
function queryString(value: unknown): string {
  const raw = Array.isArray(value) ? value[0] : value
  return raw == null ? '' : String(raw).trim()
}

export default defineApi(async (event) => {
  const boardId = parseBoardParam(event, 'id', 'ID доски')
  const query = getQuery(event)

  const rawEntity = queryString(query.entity)
  let entity: BoardLogEntity | null = null
  if (rawEntity) {
    if (!(BOARD_LOG_ENTITIES as readonly string[]).includes(rawEntity)) {
      throw createError({ statusCode: 400, statusMessage: 'Неизвестная сущность журнала' })
    }
    entity = rawEntity as BoardLogEntity
  }

  const rawAction = queryString(query.action)
  let action: BoardLogAction | null = null
  if (rawAction) {
    if (!(BOARD_LOG_ACTIONS as readonly string[]).includes(rawAction)) {
      throw createError({ statusCode: 400, statusMessage: 'Неизвестное действие журнала' })
    }
    action = rawAction as BoardLogAction
  }

  const search = queryString(query.q).slice(0, BOARD_LOG_QUERY_LIMITS.queryMax)

  const listQuery: BoardLogListQuery = {
    entity,
    action,
    actorId: parseBoardQueryId(event, 'actorId', 'ID автора') ?? null,
    taskId: parseBoardQueryId(event, 'taskId', 'ID задачи') ?? null,
    from: queryString(query.from) || null,
    to: queryString(query.to) || null,
    q: search || null,
    limit: normalizeListLimit(
      query.limit,
      BOARD_LOG_QUERY_LIMITS.pageSize,
      BOARD_LOG_QUERY_LIMITS.maxPageSize
    ),
    offset: normalizeListOffset(query.offset)
  }

  return getBoardLog(boardId, listQuery)
})
