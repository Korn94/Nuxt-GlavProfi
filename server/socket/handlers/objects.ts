// server/socket/handlers/objects.ts
/**
 * Realtime страницы объекта (/cabinet/objects/[id]), организации и списка объектов.
 *
 * Архитектура:
 * - REST-эндпоинты после успешной записи в БД вызывают notifyObjectChanged(...)
 * - Рассылка идёт в комнаты:
 *     object:{id}         — открытая страница объекта (в т.ч. сводный режим)
 *     object-group:{id}   — страница объекта + вкладки объектов организации
 *     objects:list        — список объектов (/cabinet/objects)
 * - Клиент подписывается сам: object:subscribe / objects:subscribe (ACL: objects.view)
 * - Комнаты досок (board:{id}) работают отдельно через join/leave — не смешиваем.
 *
 * Стратегия события — «инвалидация → перезагрузка» (payload без денежных данных).
 */

import type { Socket } from 'socket.io'
import { eq, inArray } from 'drizzle-orm'
import { db } from '../../db'
import { objects } from '../../db/schema'
import {
  getObjectRoomName,
  getObjectGroupRoomName,
  OBJECTS_LIST_ROOM,
  resolveObjectChangeGroupIds,
  type ObjectChangedPayload,
  type ObjectRealtimeAction,
  type ObjectRealtimeEntity
} from 'shared/types/objectRealtime'
import { getIO } from '../common'
import { socketLog } from '../logger'
import { requirePermission, withAcl, type SocketUser } from '../utils'

// ============================================
// ТИПЫ
// ============================================

export interface NotifyObjectChangedParams {
  /** Затронутые объекты (id могут быть null/undefined — отфильтруем) */
  objectIds?: Array<number | null | undefined>
  /** Дополнительные организации (например, старая группа при переносе объекта) */
  groupIds?: Array<number | null | undefined>
  entity: ObjectRealtimeEntity
  action: ObjectRealtimeAction
}

export interface ObjectSubscribePayload {
  objectId?: number | string | null
  groupId?: number | string | null
}

// ============================================
// ХЕЛПЕРЫ
// ============================================

function uniquePositiveIds(ids?: Array<number | null | undefined>): number[] {
  const result = new Set<number>()
  for (const raw of ids || []) {
    const id = Number(raw)
    if (Number.isInteger(id) && id > 0) result.add(id)
  }
  return Array.from(result)
}

// ============================================
// РАССЫЛКА (вызывается из REST-эндпоинтов)
// ============================================

/**
 * Оповестить клиентов об изменении данных объекта/организации.
 *
 * Никогда не бросает исключение: рассылка выполняется после записи в БД,
 * и её сбой не должен ломать ответ API.
 */
export async function notifyObjectChanged(params: NotifyObjectChangedParams): Promise<void> {
  try {
    const io = getIO()
    if (!io) return

    const objectIds = uniquePositiveIds(params.objectIds)

    // Группы объектов добираем из БД одним запросом: так событие дойдёт и до
    // сводного режима (комната организации), и до карточки организации.
    const objectGroupMap = new Map<number, number | null>()
    if (objectIds.length > 0) {
      const rows = await db
        .select({ id: objects.id, groupId: objects.groupId })
        .from(objects)
        .where(inArray(objects.id, objectIds))

      for (const row of rows) {
        objectGroupMap.set(Number(row.id), row.groupId ? Number(row.groupId) : null)
      }
    }

    const groupIds = resolveObjectChangeGroupIds({
      objectIds,
      groupIds: params.groupIds,
      objectGroupMap
    })

    const basePayload: ObjectChangedPayload = {
      objectId: objectIds[0] ?? null,
      objectIds: objectIds.length > 0 ? objectIds : undefined,
      groupId: groupIds[0] ?? null,
      entity: params.entity,
      action: params.action
    }

    // В комнату объекта отправляем payload с ЕГО objectId, в комнату организации —
    // с ЕЁ groupId: клиент фильтрует события по своему контексту
    // (isObjectEventRelevant), поэтому подмена id в payload обязательна.
    for (const objectId of objectIds) {
      io.to(getObjectRoomName(objectId)).emit('object:changed', { ...basePayload, objectId })
    }
    for (const groupId of groupIds) {
      io.to(getObjectGroupRoomName(groupId)).emit('object:changed', { ...basePayload, groupId })
    }
    io.to(OBJECTS_LIST_ROOM).emit('object:changed', basePayload)

    socketLog(
      `[ObjectSocket] 📣 ${params.entity}:${params.action} ` +
      `objects=[${objectIds.join(',')}] groups=[${groupIds.join(',')}]`
    )
  } catch (error) {
    console.error('[ObjectSocket] ❌ Ошибка рассылки object:changed:', error)
  }
}

// ============================================
// ОБРАБОТЧИКИ ПОДПИСОК (клиент → сервер)
// ============================================

/**
 * Подписки на комнаты объектов:
 * - object:subscribe   { objectId, groupId? } — страница объекта (+ комната организации)
 * - object:unsubscribe { objectId, groupId? }
 * - objects:subscribe  — страница списка объектов (/cabinet/objects)
 * - objects:unsubscribe
 */
export function setupObjectHandlers(socket: Socket, user: SocketUser): void {
  const userId = user.id

  socket.on('object:subscribe', withAcl(socket, async (data?: ObjectSubscribePayload | number) => {
    const raw: ObjectSubscribePayload = typeof data === 'number'
      ? { objectId: data, groupId: null }
      : (data || {})

    const objectId = Number(raw.objectId)
    if (!Number.isInteger(objectId) || objectId <= 0) {
      socket.emit('error', {
        code: 'INVALID_OBJECT_ID',
        message: 'Некорректный ID объекта'
      })
      return
    }

    // 🛡️ ACL: подписка на объект доступна только с правом просмотра объектов
    await requirePermission(socket, user, 'objects', 'view')

    const [object] = await db
      .select({ id: objects.id, groupId: objects.groupId })
      .from(objects)
      .where(eq(objects.id, objectId))
      .limit(1)

    if (!object) {
      socket.emit('error', {
        code: 'OBJECT_NOT_FOUND',
        message: `Объект ${objectId} не найден`
      })
      socket.emit('object:subscribed', { objectId, groupId: null, success: false })
      return
    }

    await socket.join(getObjectRoomName(objectId))

    // Комната организации: только если объект реально входит в запрошенную группу
    const objectGroupId = object.groupId ? Number(object.groupId) : null
    const requestedGroupId = raw.groupId != null ? Number(raw.groupId) : null
    let joinedGroupId: number | null = null

    if (objectGroupId && (!requestedGroupId || requestedGroupId === objectGroupId)) {
      await socket.join(getObjectGroupRoomName(objectGroupId))
      joinedGroupId = objectGroupId
    } else if (requestedGroupId && requestedGroupId !== objectGroupId) {
      socketLog(
        `[ObjectSocket] ⚠️ User ${userId} запросил группу ${requestedGroupId}, ` +
        `но объект ${objectId} в ней не состоит (groupId=${objectGroupId}) — комната группы пропущена`
      )
    }

    socket.emit('object:subscribed', { objectId, groupId: joinedGroupId, success: true })
    socketLog(
      `[ObjectSocket] ✅ User ${userId} подписан на object:${objectId}` +
      (joinedGroupId ? ` + object-group:${joinedGroupId}` : '')
    )
  }))

  socket.on('object:unsubscribe', async (data?: ObjectSubscribePayload | number) => {
    try {
      const raw: ObjectSubscribePayload = typeof data === 'number'
        ? { objectId: data, groupId: null }
        : (data || {})

      const objectId = Number(raw.objectId)
      if (!Number.isInteger(objectId) || objectId <= 0) return

      await socket.leave(getObjectRoomName(objectId))

      const groupId = Number(raw.groupId)
      const hasGroupId = Number.isInteger(groupId) && groupId > 0
      if (hasGroupId) {
        await socket.leave(getObjectGroupRoomName(groupId))
      }

      socket.emit('object:unsubscribed', {
        objectId,
        groupId: hasGroupId ? groupId : null,
        success: true
      })
      socketLog(`[ObjectSocket] 📴 User ${userId} отписан от object:${objectId}`)
    } catch (error) {
      console.error(`[ObjectSocket] ❌ Ошибка отписки user=${userId}:`, error)
    }
  })

  socket.on('objects:subscribe', withAcl(socket, async () => {
    // 🛡️ ACL: список объектов доступен только с правом просмотра объектов
    await requirePermission(socket, user, 'objects', 'view')

    await socket.join(OBJECTS_LIST_ROOM)
    socket.emit('objects:subscribed', { success: true })
    socketLog(`[ObjectSocket] ✅ User ${userId} подписан на ${OBJECTS_LIST_ROOM}`)
  }))

  socket.on('objects:unsubscribe', async () => {
    try {
      await socket.leave(OBJECTS_LIST_ROOM)
      socket.emit('objects:unsubscribed', { success: true })
      socketLog(`[ObjectSocket] 📴 User ${userId} отписан от ${OBJECTS_LIST_ROOM}`)
    } catch (error) {
      console.error(`[ObjectSocket] ❌ Ошибка отписки от списка user=${userId}:`, error)
    }
  })
}
