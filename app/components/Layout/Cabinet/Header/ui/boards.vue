<!-- app/components/Layout/Cabinet/Header/ui/boards.vue -->
<!--
  📋 Меню «Доски» в сайдбаре кабинета: папки по категориям (`objects` / `general`),
  внутри раскрытой папки — её доски. Клик по папке только раскрывает/сворачивает
  список её досок (несколько папок могут быть раскрыты одновременно), переход на
  доску — кликом по доске. Папка из URL (`?folder=<id>`) раскрывается автоматически.
  Создание/переименование/удаление — по правам страницы `boards` (create/edit/delete),
  модалки форм — FolderModal / BoardModal (они телепортируются в `body`, поэтому
  доступны из сайдбара).
  Навигация — в URL страницы: /cabinet/boards?folder=<id>&board=<id>.
-->
<template>
  <div class="boards-menu">
    <div v-if="store.foldersLoading && store.folders.length === 0" class="boards-loading">
      <Icon name="mdi:loading" class="spin" size="14" />
      <span>Загрузка...</span>
    </div>

    <template v-else>
      <section v-for="group in groups" :key="group.category" class="boards-group">
        <header class="boards-group__head">
          <div class="boards-group__title">
            <Icon :name="group.icon" size="14" />
            <span>{{ group.label }}</span>
          </div>
          <button
            v-if="canCreate"
            class="crm-icon-btn"
            :title="`Создать папку: ${group.label}`"
            @click="openFolderModal(group.category)"
          >
            <Icon name="mdi:plus" size="16" />
          </button>
        </header>

        <p v-if="group.folders.length === 0" class="boards-group__empty">Нет папок</p>

        <ul v-else class="folder-list">
          <li v-for="folder in group.folders" :key="folder.id" class="folder-node">
            <div
              class="folder-item"
              :class="{ 'folder-item--active': folder.id === activeFolderId }"
              role="button"
              tabindex="0"
              :aria-expanded="isExpanded(folder.id)"
              @click="toggleFolder(folder)"
              @keydown.enter.prevent="toggleFolder(folder)"
              @keydown.space.prevent="toggleFolder(folder)"
            >
              <Icon
                name="mdi:chevron-right"
                size="16"
                class="folder-item__chevron"
                :class="{ 'folder-item__chevron--open': isExpanded(folder.id) }"
              />
              <Icon
                :name="isExpanded(folder.id) ? 'mdi:folder-open' : 'mdi:folder-outline'"
                size="16"
                class="folder-item__icon"
              />
              <span class="folder-item__name">{{ folder.name }}</span>
              <span class="folder-item__count">{{ folder.boardsCount ?? 0 }}</span>
              <span class="folder-item__actions">
                <button
                  v-if="canEdit"
                  class="crm-icon-btn"
                  title="Переименовать папку"
                  @click.stop="openFolderModal(group.category, folder)"
                >
                  <Icon name="mdi:pencil-outline" size="13" />
                </button>
                <button
                  v-if="canDelete"
                  class="crm-icon-btn crm-icon-btn--danger"
                  title="Удалить папку"
                  @click.stop="removeFolder(folder)"
                >
                  <Icon name="mdi:trash-can-outline" size="13" />
                </button>
              </span>
            </div>

            <!-- Доски раскрытой папки -->
            <div v-if="isExpanded(folder.id)" class="board-list">
              <p
                v-if="loadingFolders.has(folder.id) && store.boardsOfFolder(folder.id).length === 0"
                class="board-list__loading"
              >
                <Icon name="mdi:loading" class="spin" size="13" />
                <span>Загрузка...</span>
              </p>

              <p v-else-if="store.boardsOfFolder(folder.id).length === 0" class="board-list__empty">
                Досок нет
              </p>

              <div
                v-for="board in store.boardsOfFolder(folder.id)"
                :key="board.id"
                class="board-item"
                :class="{ 'board-item--active': board.id === activeBoardId }"
                @click="goToBoard(folder, board)"
              >
                <Icon name="mdi:view-column-outline" size="15" class="board-item__icon" />
                <span class="board-item__name">{{ board.name }}</span>
                <span class="board-item__actions">
                  <button
                    v-if="canEdit"
                    class="crm-icon-btn"
                    title="Настройки доски"
                    @click.stop="openBoardModal(folder, board)"
                  >
                    <Icon name="mdi:pencil-outline" size="13" />
                  </button>
                  <button
                    v-if="canDelete"
                    class="crm-icon-btn crm-icon-btn--danger"
                    title="Удалить доску"
                    @click.stop="removeBoard(board)"
                  >
                    <Icon name="mdi:trash-can-outline" size="13" />
                  </button>
                </span>
              </div>

              <button v-if="canCreate" class="board-list__add" @click="openBoardModal(folder)">
                <Icon name="mdi:plus" size="14" />
                Доска
              </button>
            </div>

          </li>
        </ul>
      </section>

      <div v-if="store.folders.length === 0" class="boards-zero">
        <Icon name="mdi:folder-open-outline" size="28" />
        <p>Нет папок с досками</p>
      </div>

    </template>

    <button class="boards-all" @click="goToBoards">
      <Icon name="mdi:view-column-outline" size="14" />
      Все доски
    </button>

    <!-- Модалки форм: телепортируются в body (PagesCabinetUiModal) -->
    <PagesCabinetBoardsFolderModal
      v-model:visible="folderModalVisible"
      :folder="editingFolder"
      :category="folderCategory"
    />

    <PagesCabinetBoardsBoardModal
      v-model:visible="boardModalVisible"
      :board="editingBoard"
      :folder="boardFolder"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useBoardsStore } from 'stores/boards'
import { usePermissions } from '~/composables/usePermissions'
import { useNotifications } from '~/composables/useNotifications'
import type { BoardDto, BoardFolderCategory, BoardFolderDto } from 'shared/types/boards'

const emit = defineEmits<{ closeSidebar: [] }>()

const route = useRoute()
const router = useRouter()
const store = useBoardsStore()
const notifications = useNotifications()
const { can } = usePermissions()

const canCreate = computed(() => can('boards', 'create'))
const canEdit = computed(() => can('boards', 'edit'))
const canDelete = computed(() => can('boards', 'delete'))

const groups = computed(() => [
  {
    category: 'objects' as BoardFolderCategory,
    label: 'Доски объектов',
    icon: 'mdi:home-outline',
    folders: store.foldersOfCategory('objects')
  },
  {
    category: 'general' as BoardFolderCategory,
    label: 'Общие доски',
    icon: 'mdi:folder-outline',
    folders: store.foldersOfCategory('general')
  }
])

/** Числовой ID из query-параметра (иначе null) */
function toId(value: unknown): number | null {
  const raw = Array.isArray(value) ? value[0] : value
  const id = Number(raw)
  return Number.isInteger(id) && id > 0 ? id : null
}

const activeFolderId = computed(() => toId(route.query.folder))
const activeBoardId = computed(() => toId(route.query.board))

// ── Раскрытие папок ────────────────────────────────────────────────
// Состояние раскрытия живёт отдельно от URL: клик по папке только
// раскрывает/сворачивает список её досок (переход — кликом по доске).
// Папка из `?folder=` раскрывается автоматически (deep-link, табы досок).
const expandedFolders = ref<Set<number>>(new Set())
/** Папки, чьи доски грузятся прямо сейчас (в списке — «Загрузка...») */
const loadingFolders = ref<Set<number>>(new Set())

function isExpanded(folderId: number): boolean {
  return expandedFolders.value.has(folderId)
}

function expandFolder(folderId: number): void {
  if (expandedFolders.value.has(folderId)) return
  expandedFolders.value = new Set([...expandedFolders.value, folderId])
}

function collapseFolder(folderId: number): void {
  expandedFolders.value = new Set([...expandedFolders.value].filter(id => id !== folderId))
}

/** Клик по папке: раскрыть/свернуть её доски (доски грузятся лениво) */
async function toggleFolder(folder: BoardFolderDto): Promise<void> {
  if (isExpanded(folder.id)) {
    collapseFolder(folder.id)
    return
  }
  expandFolder(folder.id)
  if (store.boardsOfFolder(folder.id).length > 0 || loadingFolders.value.has(folder.id)) return

  loadingFolders.value = new Set([...loadingFolders.value, folder.id])
  try {
    await store.fetchBoards(folder.id)
  } catch (error: any) {
    notifications.error(
      error?.data?.statusMessage || error?.message || 'Не удалось загрузить доски папки'
    )
  } finally {
    loadingFolders.value = new Set([...loadingFolders.value].filter(id => id !== folder.id))
  }
}

// Папка активной доски всегда раскрыта (URL → состояние сайдбара)
watch(
  activeFolderId,
  folderId => {
    if (folderId) expandFolder(folderId)
  },
  { immediate: true }
)

/** Выбор доски активной папки */
async function goToBoard(folder: BoardFolderDto, board: BoardDto): Promise<void> {
  await router.push({
    path: '/cabinet/boards',
    query: { folder: String(folder.id), board: String(board.id) }
  })
  emit('closeSidebar')
}

function goToBoards(): void {
  router.push('/cabinet/boards')
  emit('closeSidebar')
}

// ── Модалка папки ──────────────────────────────────────────────────
const folderModalVisible = ref(false)
const editingFolder = ref<BoardFolderDto | null>(null)
const folderCategory = ref<BoardFolderCategory>('general')

function openFolderModal(category: BoardFolderCategory, folder: BoardFolderDto | null = null): void {
  folderCategory.value = folder?.category ?? category
  editingFolder.value = folder
  folderModalVisible.value = true
}

async function removeFolder(folder: BoardFolderDto): Promise<void> {
  if (!window.confirm(`Удалить папку «${folder.name}» со всеми досками и задачами?`)) return
  try {
    await store.deleteFolder(folder.id)
    collapseFolder(folder.id)
    notifications.success(`Папка «${folder.name}» удалена`)
    // Удалили открытую папку — убираем её из URL (страница покажет пустое состояние)
    if (activeFolderId.value === folder.id && route.path.startsWith('/cabinet/boards')) {
      await router.replace({ path: '/cabinet/boards', query: {} })
    }
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось удалить папку')
  }
}

// ── Модалка доски ──────────────────────────────────────────────────
const boardModalVisible = ref(false)
const editingBoard = ref<BoardDto | null>(null)
const boardFolder = ref<BoardFolderDto | null>(null)

function openBoardModal(folder: BoardFolderDto, board: BoardDto | null = null): void {
  boardFolder.value = folder
  editingBoard.value = board
  boardModalVisible.value = true
}

async function removeBoard(board: BoardDto): Promise<void> {
  if (!window.confirm(`Удалить доску «${board.name}» со всеми задачами?`)) return
  try {
    await store.deleteBoard(board.id)
    notifications.success(`Доска «${board.name}» удалена`)
    // Удалили открытую доску — переходим на первую оставшуюся в папке
    if (activeBoardId.value === board.id && route.path.startsWith('/cabinet/boards')) {
      const next = store.boardsOfFolder(board.folderId)[0] ?? null
      await router.replace({
        path: '/cabinet/boards',
        query: { folder: String(board.folderId), ...(next ? { board: String(next.id) } : {}) }
      })
    }
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось удалить доску')
  }
}

onMounted(() => {
  if (store.folders.length === 0 && !store.foldersLoading) {
    store.fetchFolders().catch(() => undefined)
  }
})
</script>

<style lang="scss" scoped>
.boards-menu {
  padding: 4px 0 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.boards-group {
  margin-bottom: 10px;

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 4px 10px 6px;
  }

  &__title {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: var(--crm-text-xs);
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--crm-text-muted);
  }

  &__empty {
    margin: 0;
    padding: 4px 12px 8px;
    font-size: var(--crm-text-sm);
    color: var(--crm-text-disabled);
  }
}

.folder-list {
  list-style: none;
  margin: 0;
  padding: 0 8px;
}

// Шеврон раскрытия папки (поворот на 90° в раскрытом состоянии)
.folder-item__chevron {
  color: var(--crm-text-muted);
  flex-shrink: 0;
  transition: transform 0.18s ease;

  &--open {
    transform: rotate(90deg);
  }
}

.folder-item,
.board-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border-radius: var(--crm-radius-md);
  cursor: pointer;
  color: var(--crm-text-secondary);
  transition: var(--crm-transition);

  &__icon {
    color: var(--crm-accent);
    flex-shrink: 0;
    opacity: 0.7;
    transition: var(--crm-transition);
  }

  &__name {
    flex: 1;
    min-width: 0;
    font-size: var(--crm-text-md);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__count {
    font-size: var(--crm-text-xs);
    font-weight: 600;
    padding: 1px 6px;
    border-radius: 10px;
    background: var(--crm-bg-overlay);
    color: var(--crm-text-muted);
    flex-shrink: 0;
  }

  &__actions {
    display: none;
    align-items: center;
    gap: 2px;
    flex-shrink: 0;
  }

  &:focus-visible {
    outline: 2px solid var(--crm-accent-border);
    outline-offset: -2px;
  }

  &:hover {
    background: var(--crm-bg-elevated);
    color: var(--crm-text-primary);

    .folder-item__icon,
    .board-item__icon {
      opacity: 1;
    }

    .folder-item__actions,
    .board-item__actions {
      display: flex;
    }

    .folder-item__count {
      display: none;
    }
  }

  &--active {
    background: var(--crm-accent-dim);
    color: var(--crm-accent);

    .folder-item__icon,
    .board-item__icon {
      opacity: 1;
      color: var(--crm-accent);
    }

    .folder-item__count {
      background: var(--crm-accent-dim);
      color: var(--crm-accent);
    }

    &:hover {
      background: var(--crm-accent-dim);
      color: var(--crm-accent);
    }
  }
}

.board-list {
  margin: 2px 0 4px 14px;
  padding-left: 10px;
  border-left: 1px solid var(--crm-border);

  &__empty {
    margin: 0;
    padding: 4px 8px;
    font-size: var(--crm-text-sm);
    color: var(--crm-text-disabled);
  }

  &__loading {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    padding: 4px 8px;
    font-size: var(--crm-text-sm);
    color: var(--crm-text-muted);
  }

  &__add {
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    margin-top: 2px;
    padding: 6px 8px;
    background: transparent;
    border: 1px dashed var(--crm-border-hover);
    border-radius: var(--crm-radius-md);
    color: var(--crm-text-muted);
    font-size: var(--crm-text-sm);
    font-family: inherit;
    cursor: pointer;
    transition: var(--crm-transition);

    &:hover {
      border-color: var(--crm-accent-border);
      background: var(--crm-accent-dim);
      color: var(--crm-accent);
    }
  }
}

.boards-loading,
.boards-empty {
  padding: 8px 12px;
  font-size: var(--crm-text-sm);
  color: var(--crm-text-muted);
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
}

.boards-zero {
  padding: 16px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  color: var(--crm-text-muted);

  p {
    margin: 0;
    font-size: var(--crm-text-sm);
    color: var(--crm-text-muted);
  }
}

.boards-all {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 6px 16px 0;
  padding: 7px 10px;
  background: transparent;
  border: 1px dashed var(--crm-border-hover);
  border-radius: var(--crm-radius-md);
  color: var(--crm-text-secondary);
  font-size: var(--crm-text-sm);
  font-family: inherit;
  cursor: pointer;
  transition: var(--crm-transition);

  &:hover {
    border-color: var(--crm-accent-border);
    background: var(--crm-accent-dim);
    color: var(--crm-accent);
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

