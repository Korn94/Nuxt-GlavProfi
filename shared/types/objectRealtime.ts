// shared/types/objectRealtime.ts
/**
 * Контракт realtime-событий объекта строительства.
 *
 * Используется:
 * - сервер: server/socket/handlers/objects.ts (рассылка из REST-эндпоинтов)
 * - клиент: services/socket.service.ts, app/composables/objects/useObjectRealtime.ts
 *
 * Стратегия — «инвалидация → перезагрузка»: событие несёт только «что и по какому
 * объекту изменилось», клиент сам перечитывает нужные GET-эндпоинты (они уже
 * проверяют права и финансы через financeGuard). Денежных данных в событии нет.
 */

/** Сущность, изменение которой может повлиять на страницу объекта / список объектов */
export type ObjectRealtimeEntity =
  | 'object'
  | 'object-group'
  | 'coming'
  | 'work'
  | 'agreement'
  | 'material'
  | 'budget'
  | 'act'
  | 'invoice'
  | 'contract'
  | 'subcontract'

export type ObjectRealtimeAction = 'created' | 'updated' | 'deleted'

export interface ObjectChangedPayload {
  /** Конкретный объект (если событие относится к одному объекту) */
  objectId?: number | null
  /** Все затронутые объекты (массовые операции: подневка, сводный режим) */
  objectIds?: number[]
  /** Организация объектов (если объект привязан к группе) */
  groupId?: number | null
  entity: ObjectRealtimeEntity
  action: ObjectRealtimeAction
}

// ============================================
// КОМНАТЫ
// ============================================

export const OBJECT_ROOM_PREFIX = 'object:'
export const OBJECT_GROUP_ROOM_PREFIX = 'object-group:'
/** Комната страницы списка объектов (/cabinet/objects) — получает все события */
export const OBJECTS_LIST_ROOM = 'objects:list'

export function getObjectRoomName(objectId: number): string {
  return `${OBJECT_ROOM_PREFIX}${objectId}`
}

export function getObjectGroupRoomName(groupId: number): string {
  return `${OBJECT_GROUP_ROOM_PREFIX}${groupId}`
}

function parsePositiveId(roomName: string, prefix: string): number | null {
  if (!roomName.startsWith(prefix)) return null
  const raw = roomName.slice(prefix.length)
  if (!/^\d+$/.test(raw)) return null
  const id = Number(raw)
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

/** Извлечь objectId из имени комнаты "object:123" */
export function parseObjectRoomName(roomName: string): number | null {
  return parsePositiveId(roomName, OBJECT_ROOM_PREFIX)
}

/** Извлечь groupId из имени комнаты "object-group:5" */
export function parseObjectGroupRoomName(roomName: string): number | null {
  return parsePositiveId(roomName, OBJECT_GROUP_ROOM_PREFIX)
}

// ============================================
// ФИЛЬТРАЦИЯ
// ============================================

export interface ObjectRealtimeScope {
  objectId?: number | null
  groupId?: number | null
}

/**
 * Относится ли событие к контексту страницы объекта:
 * - к текущему объекту (objectId / objectIds)
 * - либо к его организации (group room / сводный режим ?view=all)
 */
export function isObjectEventRelevant(
  payload: ObjectChangedPayload | null | undefined,
  scope: ObjectRealtimeScope
): boolean {
  if (!payload || typeof payload !== 'object') return false

  const objectIds = new Set<number>()
  if (typeof payload.objectId === 'number') objectIds.add(payload.objectId)
  if (Array.isArray(payload.objectIds)) {
    for (const id of payload.objectIds) {
      if (typeof id === 'number') objectIds.add(id)
    }
  }

  if (scope.objectId != null && objectIds.has(scope.objectId)) return true
  if (scope.groupId != null && payload.groupId != null && payload.groupId === scope.groupId) return true

  return false
}

/**
 * Валидна ли форма события для «глобального» списка объектов.
 * Список (/cabinet/objects) показывает финансы/статусы/группу, поэтому
 * реагирует на любое корректное событие object:changed.
 */
export function isObjectsListEvent(payload: unknown): payload is ObjectChangedPayload {
  if (!payload || typeof payload !== 'object') return false
  const candidate = payload as Partial<ObjectChangedPayload>
  return typeof candidate.entity === 'string' && typeof candidate.action === 'string'
}

// ============================================
// МАРШРУТИЗАЦИЯ ПО КОМНАТАМ (сервер)
// ============================================

function uniquePositiveIds(ids?: Array<number | null | undefined>): number[] {
  const result = new Set<number>()
  for (const raw of ids || []) {
    const id = Number(raw)
    if (Number.isInteger(id) && id > 0) result.add(id)
  }
  return Array.from(result)
}

/**
 * Список комнат, в которые нужно отправить событие object:changed:
 * - object:{id} для каждого затронутого объекта
 * - object-group:{id} для каждой организации (явной или из objectGroupMap)
 * - objects:list — всегда (страница списка объектов)
 *
 * objectGroupMap: id объекта → id организации (добирается из БД на сервере).
 */
export function resolveObjectChangeRooms(options: {
  objectIds?: Array<number | null | undefined>
  groupIds?: Array<number | null | undefined>
  objectGroupMap?: Map<number, number | null>
}): string[] {
  const objectIds = uniquePositiveIds(options.objectIds)
  const rooms = new Set<string>()

  for (const objectId of objectIds) {
    rooms.add(getObjectRoomName(objectId))
  }

  const groups = new Set<number>(uniquePositiveIds(options.groupIds))
  if (options.objectGroupMap) {
    for (const objectId of objectIds) {
      const groupId = options.objectGroupMap.get(objectId)
      if (groupId) groups.add(groupId)
    }
  }
  for (const groupId of groups) {
    rooms.add(getObjectGroupRoomName(groupId))
  }

  rooms.add(OBJECTS_LIST_ROOM)
  return Array.from(rooms)
}

/** Собрать все организации события (явные + из objectGroupMap) */
export function resolveObjectChangeGroupIds(options: {
  objectIds?: Array<number | null | undefined>
  groupIds?: Array<number | null | undefined>
  objectGroupMap?: Map<number, number | null>
}): number[] {
  const objectIds = uniquePositiveIds(options.objectIds)
  const groups = new Set<number>(uniquePositiveIds(options.groupIds))
  if (options.objectGroupMap) {
    for (const objectId of objectIds) {
      const groupId = options.objectGroupMap.get(objectId)
      if (groupId) groups.add(groupId)
    }
  }
  return Array.from(groups)
}
