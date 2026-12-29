<!-- app/components/pages/Cabinet/Boards/Board.vue -->
<!--
  🧩 Канбан выбранной доски: шапка, колонки (drag & drop порядка — право boards:special)
  и модалки задачи/колонки. Данные берутся из снапшота стора (обновляет родитель).
-->
<template>
  <div class="kb">
    <header class="kb__head">
      <div class="kb__head-text">
        <h2 class="kb__title">{{ board?.name || 'Доска' }}</h2>
        <p v-if="board?.description" class="kb__desc">{{ board.description }}</p>
        <p v-else-if="board?.object" class="kb__desc">
          <Icon name="mdi:office-building-outline" size="13" />
          {{ board.object.name }}
        </p>
      </div>

      <div class="kb__head-actions">
        <span v-if="board" class="kb__stat">
          {{ columns.length }} колонок · {{ tasks.length }} задач
        </span>
        <button
          type="button"
          class="crm-btn crm-btn--ghost crm-btn--sm"
          title="Журнал изменений доски"
          @click="openLog()"
        >
          <Icon name="mdi:history" size="14" />
          Журнал
        </button>
        <!-- 🔔 Подписка на доску (колокольчик, как на YouTube) -->
        <button
          v-if="board"
          type="button"
          class="crm-btn crm-btn--ghost crm-btn--sm kb__bell"
          :class="{ 'kb__bell--active': board.isSubscribed }"
          :disabled="store.subscriptionSaving"
          :title="bellTitle"
          :aria-pressed="board.isSubscribed"
          @click="toggleSubscription()"
        >
          <Icon :name="board.isSubscribed ? 'mdi:bell-ring' : 'mdi:bell-outline'" size="14" />
          {{ board.isSubscribed ? 'Вы подписаны' : 'Подписаться' }}
        </button>
        <button
          type="button"
          class="crm-btn crm-btn--ghost crm-btn--sm"
          title="Настройки доски"
          @click="openSettings()"
        >
          <Icon name="mdi:cog-outline" size="14" />
          Настройки
        </button>
        <button
          v-if="canCreate"
          class="crm-btn crm-btn--ghost crm-btn--sm"
          @click="openColumnModal()"
        >
          <Icon name="mdi:plus" size="14" />
          Колонка
        </button>
      </div>
    </header>

    <div v-if="!board" class="kb__state">
      <Icon name="mdi:loading" class="spin" size="16" />
      <span>Загрузка доски...</span>
    </div>

    <div v-else-if="columns.length === 0" class="kb__state kb__state--empty">
      <Icon name="mdi:view-column-outline" size="40" />
      <p>{{ canCreate ? 'В доске пока нет колонок — добавьте первую' : 'В доске пока нет колонок' }}</p>
      <button
        v-if="canCreate"
        class="crm-btn crm-btn--solid crm-btn--sm"
        @click="openColumnModal()"
      >
        <Icon name="mdi:plus" size="14" />
        Добавить колонку
      </button>
    </div>

    <div v-else class="kb__cols">
      <VueDraggable
        v-model="columnsModel"
        class="kb__track"
        group="board-columns"
        item-key="id"
        handle=".kb-col__grip"
        :disabled="!canDrag"
        @end="onColumnsEnd"
      >
        <PagesCabinetBoardsColumn
          v-for="column in columnsModel"
          :key="column.id"
          :column="column"
          :can-drag="canDrag"
          @open-task="openTask"
          @edit-column="openColumnModal"
          @order-changed="persistOrder"
        />
      </VueDraggable>
    </div>

    <PagesCabinetBoardsTaskModal
      :task-id="activeTaskId"
      @close="closeTask"
      @view-log="openTaskLog"
    />
    <PagesCabinetBoardsColumnModal v-model:visible="columnModalVisible" :column="editingColumn" />
    <PagesCabinetBoardsBoardLogDrawer
      :visible="logVisible"
      :board-id="props.boardId"
      :task-id="logTaskId"
      :task-title="logTaskTitle"
      @close="closeLog"
      @open-task="openTask"
      @clear-task="clearLogTask"
    />
    <PagesCabinetBoardsBoardSettingsDrawer
      :visible="settingsVisible"
      :board-id="props.boardId"
      @close="settingsVisible = false"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { VueDraggable } from 'vue-draggable-plus'
import { useBoardsStore } from 'stores/boards'
import { usePermissions } from '~/composables/usePermissions'
import { useNotifications } from '~/composables/useNotifications'
import type { BoardColumnDto, BoardTaskReorderInput } from 'shared/types/boards'

const props = defineProps<{
  boardId: number
  /** Deep-link из уведомления: ?task=<id> — открыть задачу сразу */
  openTaskId?: number | null
}>()

const emit = defineEmits<{
  /** Задачу открыли по deep-link и закрыли — страница убирает ?task= из URL */
  'clear-task': []
}>()

const store = useBoardsStore()
const notifications = useNotifications()
const { can } = usePermissions()

/** Снапшот текущей доски (защита от мигания данных предыдущей доски) */
const board = computed(() => (store.currentBoard?.id === props.boardId ? store.currentBoard : null))
const columns = computed(() => (board.value ? store.columns : []))
const tasks = computed(() => (board.value ? store.tasks : []))

const canCreate = computed(() => can('boards', 'create'))
const canDrag = computed(() => can('boards', 'special'))

/** Зеркальный порядок колонок для drag & drop (сеттер мутирует снапшот стора) */
const columnsModel = computed<BoardColumnDto[]>({
  get: () => columns.value,
  set: list => {
    if (!store.snapshot) return
    store.snapshot = { ...store.snapshot, columns: list }
  }
})

async function onColumnsEnd(): Promise<void> {
  const items = columnsModel.value.map((column, index) => ({ id: column.id, order: index + 1 }))
  if (items.length === 0) return
  try {
    await store.reorderColumns(items)
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось сохранить порядок колонок')
    await store.refreshSnapshot()
  }
}

/** Сохранить порядок задач всей доски (после переноса между колонками) */
async function persistOrder(): Promise<void> {
  const items: BoardTaskReorderInput['items'] = []
  for (const column of store.columns) {
    store.tasksOfColumn(column.id).forEach((task, index) => {
      items.push({ id: task.id, columnId: column.id, order: index + 1 })
    })
  }
  if (items.length === 0) return
  try {
    await store.reorderTasks(items)
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось сохранить порядок задач')
    await store.refreshSnapshot()
  }
}

// ── Модалка задачи ─────────────────────────────────────────────────
const activeTaskId = ref<number | null>(null)

function openTask(taskId: number): void {
  activeTaskId.value = taskId
}

function closeTask(): void {
  activeTaskId.value = null
  if (props.openTaskId) emit('clear-task')
}

// Deep-link ?task=<id> (из уведомления): открываем задачу, когда она пришла в снапшоте
watch(
  () => [props.openTaskId, store.snapshot?.board.id, store.tasks.length] as const,
  ([taskId]) => {
    if (!taskId) return
    if (store.currentBoard?.id !== props.boardId) return
    if (store.taskById(taskId)) activeTaskId.value = taskId
  },
  { immediate: true }
)

// ── Журнал изменений ───────────────────────────────────────────────
const logVisible = ref(false)
/** Фильтр журнала по задаче (переход из «Истории» задачи) */
const logTaskId = ref<number | null>(null)
const logTaskTitle = ref<string | null>(null)

function openLog(): void {
  logTaskId.value = null
  logTaskTitle.value = null
  logVisible.value = true
}

function openTaskLog(payload: { id: number; title: string }): void {
  logTaskId.value = payload.id
  logTaskTitle.value = payload.title
  activeTaskId.value = null
  logVisible.value = true
}

function closeLog(): void {
  logVisible.value = false
}

function clearLogTask(): void {
  logTaskId.value = null
  logTaskTitle.value = null
}

// ── Настройки доски ────────────────────────────────────────────────
/** Панель индивидуальных настроек доски (уведомления, подписки, поведение) */
const settingsVisible = ref(false)

function openSettings(): void {
  settingsVisible.value = true
}

// ── Подписка на доску (колокольчик) ────────────────────────────────
/** Подсказка колокольчика: состояние подписки → что произойдёт по клику */
const bellTitle = computed(() =>
  board.value?.isSubscribed
    ? 'Вы подписаны на события доски — нажмите, чтобы отписаться'
    : 'Подписаться на события доски: комментарии, завершение, сроки'
)

/**
 * Подписаться / отписаться (PUT /api/boards/:id/subscription).
 * Подписанные получают события доски помимо персональных (назначение, авторство).
 */
async function toggleSubscription(): Promise<void> {
  if (!board.value || store.subscriptionSaving) return
  const next = !board.value.isSubscribed
  try {
    await store.setBoardSubscription(next)
    if (next) {
      notifications.success('Вы подписались на события доски', 'Подписка оформлена')
    } else {
      notifications.success('Вы больше не получаете события доски', 'Подписка отменена')
    }
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось изменить подписку')
  }
}

// ── Модалка колонки ────────────────────────────────────────────────
const columnModalVisible = ref(false)
const editingColumn = ref<BoardColumnDto | null>(null)

function openColumnModal(column: BoardColumnDto | null = null): void {
  editingColumn.value = column
  columnModalVisible.value = true
}
</script>

<style lang="scss" scoped>
.kb {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;

  &__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 16px 10px;
    border-bottom: 1px solid var(--crm-border);
  }

  &__head-text {
    min-width: 0;
  }

  &__title {
    margin: 0;
    font-size: var(--crm-text-lg);
    font-weight: 600;
    color: var(--crm-text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__desc {
    display: flex;
    align-items: center;
    gap: 5px;
    margin: 3px 0 0;
    font-size: var(--crm-text-sm);
    color: var(--crm-text-muted);
  }

  &__head-actions {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-shrink: 0;
  }

  &__stat {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
    white-space: nowrap;
  }

  // 🔔 Колокольчик подписки: активное состояние — акцентная кнопка
  &__bell {
    &--active {
      background: var(--crm-accent-dim);
      border-color: var(--crm-accent-border);
      color: var(--crm-accent);

      &:hover:not(:disabled) {
        background: var(--crm-accent-dim);
        color: var(--crm-accent);
      }
    }
  }

  &__state {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 40px 16px;
    font-size: var(--crm-text-md);
    color: var(--crm-text-muted);

    p {
      margin: 0;
      color: var(--crm-text-muted);
    }

    &--empty {
      text-align: center;
    }
  }

  &__cols {
    flex: 1;
    min-height: 0;
    overflow-x: auto;
    overflow-y: hidden;
    padding: 12px 16px 16px;
    scrollbar-width: thin;
    scrollbar-color: var(--crm-bg-overlay) transparent;
  }

  &__track {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    height: 100%;
    min-width: min-content;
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
