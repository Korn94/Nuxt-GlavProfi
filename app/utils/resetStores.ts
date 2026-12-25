// app/utils/resetStores.ts
/**
 * 🧹 Сброс пользовательских Pinia-сторов при смене/завершении сессии.
 *
 * Зачем: logout()/forceLogout()/impersonate()/login() не перезагружают
 * страницу (router.push), поэтому Pinia-состояние живёт дальше. Без сброса
 * данные одного пользователя (онлайн, посетители, кэш users, доски,
 * подневка, прайс) оставались в памяти для следующего, а realtime-подписки
 * продолжали слушать сокет-события.
 *
 * Реализация: обходим ТОЛЬКО уже созданные сторы (getStores), чтобы не
 * инстанцировать и не подтягивать в чанк модули сторов, которые в этой сессии
 * не использовались. Для каждого стора вызываем его штатный метод очистки.
 */
import { getActivePinia, getStores } from 'pinia'

type StoreReset = (store: any) => void

const STORE_RESETTERS: Record<string, StoreReset> = {
  online: store => store.clear?.(),
  visitors: store => store.clear?.(),
  users: store => store.clearCache?.(),
  foremanDaily: store => store.clear?.(),
  // Доски будут переделываться — используем их существующие clearState()
  boards: store => store.clearState?.(),
  columns: store => store.clearState?.(),
  tasks: store => store.clearState?.(),
  subtasks: store => store.clearState?.(),
  tags: store => store.clearState?.(),
  boardFolders: store => store.clearState?.(),
  taskModal: store => store.close?.(),
  'price-data': store => {
    store.setData(null)
    store.setError(null)
  },
  'price-edit': store => store.clearAllEditStates?.(),
  'price-ui': store => store.resetUIState?.(),
  // Персональные настройки (тема/уведомления): сброс к дефолтам и возврат
  // cookie-зеркал темы к дефолтам — чтобы следующий пользователь не унаследовал чужие
  userSettings: store => store.clear?.()
}

/**
 * Сбросить данные всех созданных пользовательских сторов.
 * Вызывать на клиенте при logout / forceLogout / impersonate / успешном login.
 */
export function resetSessionStores(): void {
  if (!process.client) return

  try {
    const pinia = getActivePinia()
    if (!pinia) return

    for (const store of getStores(pinia)) {
      const reset = STORE_RESETTERS[store.$id]
      if (!reset) continue

      try {
        reset(store)
      } catch (error) {
        console.error(`[resetSessionStores] Ошибка сброса стора "${store.$id}":`, error)
      }
    }
  } catch (error) {
    console.error('[resetSessionStores] Не удалось сбросить сторы:', error)
  }
}
