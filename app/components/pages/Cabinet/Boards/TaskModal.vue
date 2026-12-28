<!-- app/components/pages/Cabinet/Boards/TaskModal.vue -->
<!--
  🗒️ Модалка задачи: поля (название, описание, колонка, приоритет, срок),
  подзадачи и комментарии. Задача берётся из снапшота стора по `taskId`,
  поэтому изменения из других вкладок подхватываются автоматически.
-->
<template>
  <PagesCabinetUiModal
    :visible="Boolean(task)"
    :title="task ? 'Задача' : ''"
    size="lg"
    @update:visible="value => !value && emit('close')"
  >
    <div v-if="task" class="task-modal">
      <form class="task-modal__form" @submit.prevent="save">
        <div class="crm-field">
          <label class="crm-field__label">Название *</label>
          <input
            v-model="form.title"
            class="crm-input"
            type="text"
            maxlength="255"
            :disabled="!canEdit"
          />
        </div>

        <div class="crm-field">
          <label class="crm-field__label">Описание</label>
          <textarea v-model="form.description" class="crm-input" rows="3" :disabled="!canEdit" />
        </div>

        <div class="task-modal__row">
          <div class="crm-field">
            <label class="crm-field__label">Колонка</label>
            <select v-model="form.columnId" class="crm-input" :disabled="!canEdit">
              <option v-for="column in store.columns" :key="column.id" :value="column.id">
                {{ column.name }}
              </option>
            </select>
          </div>

          <div class="crm-field">
            <label class="crm-field__label">Приоритет</label>
            <select v-model="form.priority" class="crm-input" :disabled="!canEdit">
              <option value="low">Низкий</option>
              <option value="medium">Средний</option>
              <option value="high">Высокий</option>
              <option value="urgent">Срочно</option>
            </select>
          </div>

          <div class="crm-field">
            <label class="crm-field__label">Срок</label>
            <input v-model="form.dueDate" class="crm-input" type="date" :disabled="!canEdit" />
          </div>
        </div>

        <p v-if="task.completedDate" class="task-modal__done">
          <Icon name="mdi:check-circle-outline" size="14" />
          Завершена: {{ formatDate(task.completedDate) }}
        </p>
      </form>

      <PagesCabinetBoardsTaskSubtasks :task="task" />
      <PagesCabinetBoardsTaskComments :task-id="task.id" />
    </div>

    <template v-if="task" #footer>
      <button
        v-if="canDelete"
        class="crm-btn crm-btn--danger crm-btn--sm"
        :disabled="saving"
        @click="remove"
      >
        Удалить задачу
      </button>
      <span class="task-modal__spacer" />
      <button class="crm-btn crm-btn--ghost crm-btn--sm" :disabled="saving" @click="emit('close')">
        Закрыть
      </button>
      <button
        v-if="canEdit"
        class="crm-btn crm-btn--solid crm-btn--sm"
        :disabled="!canSubmit || saving"
        @click="save"
      >
        <Icon v-if="saving" name="mdi:loading" class="spin" size="14" />
        Сохранить
      </button>
    </template>
  </PagesCabinetUiModal>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useBoardsStore } from 'stores/boards'
import { usePermissions } from '~/composables/usePermissions'
import { useNotifications } from '~/composables/useNotifications'
import type { BoardTaskPriority } from 'shared/types/boards'

const props = defineProps<{ taskId: number | null }>()

const emit = defineEmits<{ close: [] }>()

const store = useBoardsStore()
const notifications = useNotifications()
const { can } = usePermissions()
const saving = ref(false)

const task = computed(() => (props.taskId ? store.taskById(props.taskId) : null))

const canEdit = computed(() => can('boards', 'edit'))
const canDelete = computed(() => can('boards', 'delete'))

const form = reactive({
  title: '',
  description: '',
  columnId: 0,
  priority: 'medium' as BoardTaskPriority,
  dueDate: ''
})

watch(
  () => props.taskId,
  () => {
    const current = task.value
    if (!current) return
    form.title = current.title
    form.description = current.description ?? ''
    form.columnId = current.columnId ?? store.columns[0]?.id ?? 0
    form.priority = current.priority
    form.dueDate = current.dueDate ? current.dueDate.slice(0, 10) : ''
  },
  { immediate: true }
)

const canSubmit = computed(() => form.title.trim().length > 0)

/** 'YYYY-MM-DD HH:MM:SS' / ISO → 'DD.MM.YYYY' */
function formatDate(value: string | null): string {
  if (!value) return ''
  const datePart = value.slice(0, 10)
  const [year, month, day] = datePart.split('-')
  if (!year || !month || !day) return datePart
  return `${day}.${month}.${year}`
}

async function save(): Promise<void> {
  const current = task.value
  if (!current || saving.value || !canSubmit.value) return
  const movedToColumn = Boolean(form.columnId) && form.columnId !== current.columnId
  saving.value = true
  try {
    await store.updateTask(current.id, {
      title: form.title.trim(),
      description: form.description.trim() || null,
      priority: form.priority,
      dueDate: form.dueDate || null,
      ...(movedToColumn ? { columnId: form.columnId } : {})
    })
    // При переносе в другую колонку задача встаёт в конец — перечитываем порядок
    if (movedToColumn) await store.refreshSnapshot()
    notifications.success('Задача сохранена')
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось сохранить задачу')
  } finally {
    saving.value = false
  }
}

async function remove(): Promise<void> {
  const current = task.value
  if (!current || saving.value) return
  if (!window.confirm(`Удалить задачу «${current.title}»?`)) return
  saving.value = true
  try {
    await store.deleteTask(current.id)
    notifications.success('Задача удалена')
    emit('close')
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось удалить задачу')
  } finally {
    saving.value = false
  }
}
</script>

<style lang="scss" scoped>
.task-modal {
  display: flex;
  flex-direction: column;
  gap: 16px;

  &__form {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  &__row {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;

    @media (max-width: 640px) {
      grid-template-columns: 1fr;
    }
  }

  &__done {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    font-size: var(--crm-text-sm);
    color: var(--crm-success);
  }

  &__spacer {
    flex: 1;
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
