<!-- app/components/pages/Cabinet/Boards/Column.vue -->
<!--
  🧱 Колонка канбана: шапка (тип колонки, счётчик), список задач с drag & drop
  (в т.ч. перенос между колонками) и быстрое добавление задачи.
-->
<template>
  <section class="kb-col" :class="`kb-col--${column.kind}`">
    <header class="kb-col__head">
      <span v-if="canDrag" class="kb-col__grip" title="Перетащить колонку">
        <Icon name="mdi:drag-vertical" size="16" />
      </span>

      <div class="kb-col__title">
        <span class="kb-col__name">{{ column.name }}</span>
        <span class="kb-col__kind">{{ kindLabel }}</span>
      </div>

      <span class="kb-col__count">{{ tasksModel.length }}</span>

      <button
        v-if="canEdit"
        class="crm-icon-btn"
        title="Настройки колонки"
        @click="emit('edit-column', column)"
      >
        <Icon name="mdi:pencil-outline" size="13" />
      </button>
    </header>

    <VueDraggable
      v-model="tasksModel"
      class="kb-col__tasks"
      group="board-tasks"
      item-key="id"
      :disabled="!canDrag"
      @end="onTasksEnd"
    >
      <PagesCabinetBoardsTaskCard
        v-for="task in tasksModel"
        :key="task.id"
        :task="task"
        @open="emit('open-task', task.id)"
      />
    </VueDraggable>

    <p v-if="tasksModel.length === 0" class="kb-col__empty">Задач нет</p>

    <button v-if="canCreate" class="kb-col__add" @click="startCreate">
      <Icon name="mdi:plus" size="14" />
      Задача
    </button>

    <form v-if="creating" class="kb-col__form" @submit.prevent="submitCreate">
      <input
        v-model="newTitle"
        class="crm-input"
        type="text"
        placeholder="Название задачи"
        maxlength="255"
      />
      <div class="kb-col__form-actions">
        <button type="button" class="crm-btn crm-btn--ghost crm-btn--sm" @click="cancelCreate">
          Отмена
        </button>
        <button
          type="submit"
          class="crm-btn crm-btn--solid crm-btn--sm"
          :disabled="!canSubmit || creatingTask"
        >
          Добавить
        </button>
      </div>
    </form>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { VueDraggable } from 'vue-draggable-plus'
import { useBoardsStore } from 'stores/boards'
import { usePermissions } from '~/composables/usePermissions'
import { useNotifications } from '~/composables/useNotifications'
import type { BoardColumnDto, BoardTaskWithSubtasksDto } from 'shared/types/boards'

const props = defineProps<{
  column: BoardColumnDto
  canDrag: boolean
}>()

const emit = defineEmits<{
  'open-task': [taskId: number]
  'edit-column': [column: BoardColumnDto]
  'order-changed': []
}>()

const store = useBoardsStore()
const notifications = useNotifications()
const { can } = usePermissions()

const canCreate = computed(() => can('boards', 'create'))
const canEdit = computed(() => can('boards', 'edit'))

const kindLabel = computed(() => {
  if (props.column.kind === 'done') return 'Финал'
  if (props.column.kind === 'doing') return 'В работе'
  return 'Начало'
})

/**
 * Задачи колонки: getter — из снапшота, setter — применяет результат drag & drop
 * (включая перенос из другой колонки: `columnId` меняется сразу, без дублей).
 */
const tasksModel = computed<BoardTaskWithSubtasksDto[]>({
  get: () => store.tasksOfColumn(props.column.id),
  set: list => {
    const snap = store.snapshot
    if (!snap) return
    const seen = new Set<number>()
    const moved = list.map(task => {
      seen.add(task.id)
      return task.columnId === props.column.id ? task : { ...task, columnId: props.column.id }
    })
    const rest = snap.tasks.filter(task => task.columnId !== props.column.id && !seen.has(task.id))
    store.snapshot = { ...snap, tasks: [...rest, ...moved] }
  }
})

/** Drag завершён — родитель (Board.vue) сохраняет порядок задач всей доски */
function onTasksEnd(): void {
  emit('order-changed')
}

// ── Быстрое создание задачи ────────────────────────────────────────
const creating = ref(false)
const newTitle = ref('')
const creatingTask = ref(false)
const canSubmit = computed(() => newTitle.value.trim().length > 0)

function startCreate(): void {
  creating.value = true
  newTitle.value = ''
}

function cancelCreate(): void {
  creating.value = false
  newTitle.value = ''
}

async function submitCreate(): Promise<void> {
  if (!canSubmit.value || creatingTask.value) return
  creatingTask.value = true
  try {
    await store.createTask({
      title: newTitle.value.trim(),
      columnId: props.column.id,
      priority: 'medium'
    })
    newTitle.value = ''
    creating.value = false
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось создать задачу')
  } finally {
    creatingTask.value = false
  }
}
</script>

<style lang="scss" scoped>
.kb-col {
  display: flex;
  flex-direction: column;
  width: 280px;
  max-height: 100%;
  flex-shrink: 0;
  background: var(--crm-bg-surface);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-lg);

  &--done {
    border-color: rgba(61, 214, 140, 0.3);

    .kb-col__kind {
      color: var(--crm-success);
      background: var(--crm-success-dim);
    }
  }

  &--doing {
    .kb-col__kind {
      color: var(--crm-warning);
      background: var(--crm-warning-dim);
    }
  }

  &__head {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 8px 8px 10px;
    border-bottom: 1px solid var(--crm-border);
  }

  &__grip {
    display: flex;
    color: var(--crm-text-disabled);
    cursor: grab;

    &:active {
      cursor: grabbing;
    }
  }

  &__title {
    display: flex;
    align-items: center;
    gap: 6px;
    flex: 1;
    min-width: 0;
  }

  &__name {
    font-size: var(--crm-text-md);
    font-weight: 600;
    color: var(--crm-text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__kind {
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    padding: 1px 5px;
    border-radius: 10px;
    background: var(--crm-bg-overlay);
    color: var(--crm-text-muted);
    flex-shrink: 0;
  }

  &__count {
    font-size: var(--crm-text-xs);
    font-weight: 600;
    color: var(--crm-text-muted);
    flex-shrink: 0;
  }

  &__tasks {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-height: 24px;
    padding: 8px;
    overflow-y: auto;
    scrollbar-width: thin;
    scrollbar-color: var(--crm-bg-overlay) transparent;
  }

  &__empty {
    margin: 0;
    padding: 0 10px 8px;
    font-size: var(--crm-text-sm);
    color: var(--crm-text-disabled);
  }

  &__add {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0 8px 8px;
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

  &__form {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 0 8px 8px;
  }

  &__form-actions {
    display: flex;
    justify-content: flex-end;
    gap: 6px;
  }
}
</style>
