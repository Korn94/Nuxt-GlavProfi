// server/api/boards/tasks/[id]/restore.post.ts
/**
 * ↩️ POST /api/boards/tasks/:id/restore — вернуть задачу на прежнее место
 * (колонка + позиция в ней).
 *
 * Прежнее место помнит сервер (services/boards/placeHistory.ts): его запоминает
 * любое перемещение задачи — `PUT` задачи и drag & drop (`tasks/order`).
 * Запись живёт ограниченное время; если её уже нет (истёк срок / рестарт сервера /
 * колонку удалили) или задача не завершена — 409, и клиент откатывается
 * к прежнему поведению (возврат в первую незавершающую колонку).
 *
 * ⚠️ Доступ: право boards:edit (см. server/middleware/auth.ts → '/api/boards')
 *
 * @returns { task: BoardTaskDto }
 */
import { defineApi } from '../../../../utils/defineApi'
import { parseBoardParam, requireBoardUser } from '../../../../utils/boardsHttp'
import { restoreTaskPlace } from '../../../../services/boards/service'

export default defineApi(async (event) => {
  const taskId = parseBoardParam(event, 'id', 'ID задачи')
  const user = requireBoardUser(event)
  const task = await restoreTaskPlace(taskId, user)
  return { task }
})
