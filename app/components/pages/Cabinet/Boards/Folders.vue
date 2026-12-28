<!-- app/components/pages/Cabinet/Boards/Folders.vue -->
<!--
  📁 Сайдбар раздела «Доски задач»: папки по категориям (`objects` / `general`),
  внутри активной папки — её доски. Создание/переименование/удаление — по правам
  страницы `boards` (create/edit/delete). Модалки форм — FolderModal / BoardModal.
-->
<template>
  <aside class="boards-side">
    <div v-if="store.foldersLoading && store.folders.length === 0" class="boards-side__state">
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
              @click="emit('select-folder', folder.id)"
            >
              <Icon
                :name="folder.id === activeFolderId ? 'mdi:folder-open' : 'mdi:folder-outline'"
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

            <!-- Доски активной папки -->
            <div v-if="folder.id === activeFolderId" class="board-list">
              <p v-if="store.boardsOfFolder(folder.id).length === 0" class="board-list__empty">
                Досок нет
              </p>

              <div
                v-for="board in store.boardsOfFolder(folder.id)"
                :key="board.id"
                class="board-item"
                :class="{ 'board-item--active': board.id === activeBoardId }"
                @click="emit('select-board', board.id)"
              >
                <Icon name="mdi:view-kanban-outline" size="15" class="board-item__icon" />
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
    </template>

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
  </aside>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useBoardsStore } from 'stores/boards'
import { usePermissions } from '~/composables/usePermissions'
import { useNotifications } from '~/composables/useNotifications'
import type { BoardDto, BoardFolderCategory, BoardFolderDto } from 'shared/types/boards'

defineProps<{
  activeFolderId: number | null
  activeBoardId: number | null
}>()

const emit = defineEmits<{
  'select-folder': [id: number]
  'select-board': [id: number]
}>()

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
    notifications.success(`Папка «${folder.name}» удалена`)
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
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось удалить доску')
  }
}
</script>

<style lang="scss" scoped>
.boards-side {
  width: 268px;
  flex-shrink: 0;
  padding: 10px 8px 20px;
  border-right: 1px solid var(--crm-border);
  background: var(--crm-bg-surface);
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--crm-bg-overlay) transparent;

  &__state {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 10px;
    font-size: var(--crm-text-sm);
    color: var(--crm-text-muted);
  }
}

.boards-group {
  margin-bottom: 12px;

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 4px 6px 6px;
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
    padding: 4px 10px 8px;
    font-size: var(--crm-text-sm);
    color: var(--crm-text-disabled);
  }
}

.folder-list {
  list-style: none;
  margin: 0;
  padding: 0;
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

.spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
