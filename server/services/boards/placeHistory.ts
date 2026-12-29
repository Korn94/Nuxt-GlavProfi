// server/services/boards/placeHistory.ts
/**
 * 🕘 Кратковременная память о прежнем месте задачи (для «Отменить» / «Вернуть»).
 *
 * Зачем: завершение задачи — одно нажатие (галочка на карточке), и случайный клик
 * должен отменяться возвратом задачи ровно туда, где она стояла: в прежнюю колонку
 * и на прежнюю позицию в ней.
 *
 * В БД историю не храним (для отмены случайного клика это лишнее): записи живут
 * в памяти процесса — PM2 у проекта в одном процессе, см. server/utils/rateLimit.ts —
 * и ограничены по времени (`BOARD_TASK_PLACE_TTL_MS`) и по количеству записей.
 *
 * ⚠️ Потеря памяти (рестарт/деплой) UI не ломает: клиент по 409 откатывается
 * к прежнему поведению — возврат в первую незавершающую колонку.
 */

/** Сколько живёт запись о прежнем месте задачи (60 минут) */
export const BOARD_TASK_PLACE_TTL_MS = 60 * 60 * 1000

/** Максимум записей в памяти (предохранитель от бесконечного роста) */
const MAX_PLACES = 5000

/** Прежнее место задачи: колонка + позиция в ней до перемещения */
export interface BoardTaskPlace {
  /** Доска задачи (сверяем при возврате: задача могла переехать на другую доску) */
  boardId: number
  /** Колонка, в которой задача стояла до перемещения */
  columnId: number
  /** Позиция в колонке (0 — первая) до перемещения */
  index: number
  /** Момент запоминания, мс (`Date.now()`) */
  at: number
}

const places = new Map<number, BoardTaskPlace>()
let lastSweep = 0

function sweep(now: number): void {
  if (now - lastSweep < 60_000 && places.size < MAX_PLACES) return
  lastSweep = now
  for (const [taskId, place] of places) {
    if (place.at + BOARD_TASK_PLACE_TTL_MS <= now) places.delete(taskId)
  }
  // Крайний предохранитель: при флуде уникальными задачами не растём бесконечно
  if (places.size >= MAX_PLACES) places.clear()
}

/**
 * Запомнить прежнее место задачи (перезаписывает предыдущую запись:
 * «Отменить» возвращает результат последнего перемещения).
 */
export function rememberTaskPlace(
  taskId: number,
  place: Omit<BoardTaskPlace, 'at'>,
  now: number = Date.now()
): void {
  sweep(now)
  places.set(taskId, { ...place, at: now })
}

/** Прежнее место задачи или null (не запоминали / срок хранения истёк) */
export function readTaskPlace(taskId: number, now: number = Date.now()): BoardTaskPlace | null {
  const place = places.get(taskId)
  if (!place) return null
  if (place.at + BOARD_TASK_PLACE_TTL_MS <= now) {
    places.delete(taskId)
    return null
  }
  return place
}

/** Забыть прежнее место задачи (вернули / удалили) */
export function forgetTaskPlace(taskId: number): void {
  places.delete(taskId)
}

/** Забыть записи, указывающие на колонку (колонку удалили) */
export function forgetColumnPlaces(columnId: number): void {
  for (const [taskId, place] of places) {
    if (place.columnId === columnId) places.delete(taskId)
  }
}

/** Забыть записи доски (доску удалили) */
export function forgetBoardPlaces(boardId: number): void {
  for (const [taskId, place] of places) {
    if (place.boardId === boardId) places.delete(taskId)
  }
}

/** Полностью очистить память (unit-тесты) */
export function clearTaskPlaces(): void {
  places.clear()
  lastSweep = 0
}

// ============================================
// 🧭 ПОЗИЦИЯ ЗАДАЧИ В КОЛОНКЕ
// ============================================

/**
 * Позиция задачи внутри её колонки (0 — первая) по списку задач доски.
 * Список ожидается в порядке отображения (`order`, затем `id`) — как его отдаёт
 * `repository.selectTasksByBoard`; фильтр по колонке сохраняет этот порядок.
 */
export function placeIndexInColumn(
  tasks: ReadonlyArray<{ id: number; columnId: number | null }>,
  taskId: number
): number {
  const target = tasks.find(task => task.id === taskId)
  if (!target || target.columnId === null) return 0
  const index = tasks
    .filter(task => task.columnId === target.columnId)
    .findIndex(task => task.id === taskId)
  return index < 0 ? 0 : index
}

/**
 * Список задач колонки с возвращаемой задачей на её прежней позиции.
 * Индекс ограничивается длиной списка: за время хранения памяти колонка
 * могла «усохнуть» (задачи удалили или перенесли).
 */
export function insertTaskAtPlace<T extends { id: number }>(
  columnTasks: ReadonlyArray<T>,
  task: T,
  index: number
): T[] {
  const at = Math.min(Math.max(Math.trunc(index), 0), columnTasks.length)
  return [...columnTasks.slice(0, at), task, ...columnTasks.slice(at)]
}
