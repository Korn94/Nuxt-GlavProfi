<!-- app/components/pages/Cabinet/Boards/index.vue -->
<!--
  📋 Доски задач (v2). Корень раздела: шапка + горизонтальные табы досок папки + канбан.
  Меню папок/досок — в сайдбаре кабинета (Layout/Cabinet/Header/ui/boards.vue).
  Навигация хранится в URL: ?folder=<id>&board=<id> — ссылку можно шарить.
  Realtime: подписка на комнату board:{id} и событие board:changed → refreshSnapshot().
-->
<template>
  <div class="boards-page">
    <PagesCabinetUiLayoutPageTitle
      :title="pageTitle"
      icon="mdi:clipboard-text-multiple-outline"
    >
      <template #actions>
        <button
          class="crm-btn crm-btn--ghost crm-btn--sm"
          :disabled="store.foldersLoading"
          @click="reload"
        >
          <Icon name="mdi:refresh" size="14" :class="{ spin: store.foldersLoading }" />
          Обновить
        </button>
      </template>
    </PagesCabinetUiLayoutPageTitle>

    <PagesCabinetBoardsBoardTabs
      v-if="folderId && folderBoards.length > 0"
      :boards="folderBoards"
      :active-board-id="boardId"
      @select-board="selectBoard"
    />

    <div class="boards-page__main">
      <div v-if="store.error" class="boards-notice">
        <Icon name="mdi:alert-circle-outline" size="16" />
        <span class="boards-notice__text">{{ store.error }}</span>
        <button class="crm-btn crm-btn--ghost crm-btn--sm" @click="reload">Повторить</button>
      </div>

      <PagesCabinetBoardsBoard
        v-if="boardId"
        :board-id="boardId"
        :open-task-id="taskId"
        @clear-task="clearTaskQuery"
      />

      <div v-else class="boards-empty">
        <Icon name="mdi:view-column-outline" size="48" />
        <p class="boards-empty__text">{{ emptyText }}</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useBoardsStore } from 'stores/boards'
import { useBoardRealtime } from '~/composables/boards/useBoardRealtime'

const route = useRoute()
const router = useRouter()
const store = useBoardsStore()

/** Числовой ID из query-параметра (иначе null) */
function toId(value: unknown): number | null {
  const raw = Array.isArray(value) ? value[0] : value
  const id = Number(raw)
  return Number.isInteger(id) && id > 0 ? id : null
}

const folderId = computed(() => toId(route.query.folder))
const boardId = computed(() => toId(route.query.board))
/** Deep-link из уведомления: ?task=<id> — открыть задачу в модалке */
const taskId = computed(() => toId(route.query.task))

/** Доски выбранной папки (для горизонтального меню под шапкой) */
const folderBoards = computed(() =>
  folderId.value ? store.boardsOfFolder(folderId.value) : []
)

/** Выбранная папка (для заголовка страницы) */
const activeFolder = computed(() =>
  folderId.value ? store.folders.find(folder => folder.id === folderId.value) ?? null : null
)

/** Заголовок шапки: название выбранной папки, иначе — название раздела */
const pageTitle = computed(() => activeFolder.value?.name || 'Доски задач')

const emptyText = computed(() => {
  if (store.folders.length === 0) return 'Папок пока нет — создайте первую в левом меню'
  if (!folderId.value) return 'Выберите папку в левом меню'
  if (folderBoards.value.length > 0) return 'Выберите доску в горизонтальном меню под шапкой'
  return 'В папке нет досок — создайте доску в левом меню'
})

async function reload(): Promise<void> {
  try {
    await store.fetchFolders()
    // Справочник исполнителей обновляем вместе с остальными данными (ошибка не критична)
    store.fetchAssignees(true).catch(() => undefined)
    if (folderId.value) await store.fetchBoards(folderId.value)
    if (boardId.value) await store.fetchSnapshot(boardId.value)
  } catch (error) {
    console.warn('[Доски] Не удалось обновить данные:', error)
  }
}

/** Выбор доски (горизонтальные табы): синхронизируем оба параметра URL */
async function selectBoard(id: number): Promise<void> {
  const board = store.boards.find(item => item.id === id)
  await router.replace({
    query: { ...(board ? { folder: String(board.folderId) } : {}), board: String(id) }
  })
}

/** Закрыли задачу, открытую по deep-link, — убираем ?task= из URL */
async function clearTaskQuery(): Promise<void> {
  if (!route.query.task) return
  const query = { ...route.query }
  delete query.task
  await router.replace({ query })
}

// Доска/папка из URL → подгружаем недостающие данные (ошибки складываются в store.error).
// ⚠️ Запросы запускаем синхронно (без await перед вызовом стора): так `useApi()`
// внутри стора вызывается ещё в контексте setup — это важно для SSR.
watch(
  [boardId, folderId],
  ([nextBoard, nextFolder]) => {
    if (nextFolder && store.boardsOfFolder(nextFolder).length === 0) {
      store.fetchBoards(nextFolder).catch(() => undefined)
    }
    if (nextBoard) {
      store.fetchSnapshot(nextBoard).catch(() => undefined)
    } else if (store.snapshot) {
      store.snapshot = null
    }
  },
  { immediate: true }
)

// Realtime: одно событие board:changed на доску → перезапрос снапшота.
// Папки/доски перечитываем, чтобы не расходились меню в сайдбаре и табы под шапкой.
useBoardRealtime({
  boardId,
  onChanged: payload => {
    store.refreshSnapshot()
    if (payload.entity === 'folder' || payload.entity === 'board') {
      store.fetchFolders().catch(() => undefined)
      if (folderId.value) store.fetchBoards(folderId.value).catch(() => undefined)
    }
  }
})

onMounted(async () => {
  // Справочник исполнителей задач (для мультивыбора в модалке/колонке) — ошибка не критична
  store.fetchAssignees().catch(() => undefined)
  try {
    await store.fetchFolders()
  } catch {
    // ошибка уже в store.error
  }
})
</script>

<style lang="scss" scoped>
.boards-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: var(--crm-bg-base);

  &__main {
    flex: 1;
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
}

.boards-notice {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 10px 16px 0;
  padding: 8px 12px;
  background: var(--crm-danger-dim);
  border: 1px solid rgba(242, 95, 92, 0.3);
  border-radius: var(--crm-radius-md);
  color: var(--crm-danger);
  font-size: var(--crm-text-sm);

  &__text {
    flex: 1;
    min-width: 0;
  }
}

.boards-empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  color: var(--crm-text-muted);

  &__text {
    font-size: var(--crm-text-md);
    color: var(--crm-text-muted);
    text-align: center;
    max-width: 380px;
    margin: 0;
  }
}

.spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
