<!-- app/components/pages/Cabinet/Boards/TaskModal.vue -->
<!--
  🗒️ Модалка задачи: поля (название, описание, приоритет — шкала 0..10 с ползунком, 0 — «не задан»,
  исполнители — мультивыбор, колонка, дата начала, срок), подзадачи и комментарии.
  Задача берётся из снапшота стора по `taskId`,
  поэтому изменения из других вкладок подхватываются автоматически.
  Даты: срок не может быть раньше даты начала (подсветка + блокировка «Сохранить»),
  пресеты срока («Сегодня / Завтра / +7 дн. / +30 дн. / = начало») и сводка периода
  («Длительность: 9 дней · Осталось 8 дней») — см. shared/utils/boardTaskDates.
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

        <div class="crm-field">
          <label class="crm-field__label">Приоритет</label>
          <PagesCabinetBoardsTaskPriorityScale
            v-model="form.priority"
            variant="slider"
            :disabled="!canEdit"
          />
        </div>

        <div class="crm-field">
          <label class="crm-field__label">Исполнители</label>
          <PagesCabinetBoardsTaskAssignees
            v-model="form.assigneeIds"
            :disabled="!canEdit"
            :known="task.assignees"
          />
        </div>

        <div class="task-modal__row task-modal__row--3">
          <div class="crm-field">
            <label class="crm-field__label">Колонка</label>
            <select v-model="form.columnId" class="crm-input" :disabled="!canEdit">
              <option v-for="column in store.columns" :key="column.id" :value="column.id">
                {{ column.name }}
              </option>
            </select>
          </div>

          <div class="crm-field">
            <label class="crm-field__label">Начало</label>
            <input
              v-model="form.startDate"
              class="crm-input"
              :class="{ 'task-modal__input--invalid': Boolean(dateError) }"
              type="date"
              :max="form.dueDate || undefined"
              :disabled="!canEdit"
              :title="startDateTitle"
            />
          </div>

          <div class="crm-field">
            <label class="crm-field__label">Срок</label>
            <input
              v-model="form.dueDate"
              class="crm-input"
              :class="{ 'task-modal__input--invalid': Boolean(dateError) }"
              type="date"
              :min="form.startDate || undefined"
              :disabled="!canEdit"
              :title="dueDateTitle"
            />
          </div>
        </div>

        <!-- Быстрые пресеты срока: от сегодняшнего дня, но не раньше даты начала -->
        <div v-if="canEdit" class="task-modal__presets">
          <span class="task-modal__presets-label">Срок:</span>
          <button
            v-for="preset in duePresets"
            :key="preset.key"
            type="button"
            class="task-modal__preset"
            :class="{ 'task-modal__preset--active': form.dueDate === presetDay(preset.days) }"
            :title="`Срок: ${formatBoardDayLong(presetDay(preset.days))}`"
            @click="applyDuePreset(preset.days)"
          >
            {{ preset.label }}
          </button>
          <button
            type="button"
            class="task-modal__preset"
            :class="{
              'task-modal__preset--active': Boolean(form.startDate) && form.dueDate === form.startDate
            }"
            :disabled="!form.startDate"
            :title="
              form.startDate
                ? `Срок = начало: ${formatBoardDayLong(form.startDate)}`
                : 'Сначала укажите дату начала'
            "
            @click="applyDuePresetEqualStart"
          >
            = начало
          </button>
        </div>

        <p v-if="dateError" class="task-modal__error">
          <Icon name="mdi:alert-circle-outline" size="14" />
          {{ dateError }}
        </p>
        <p v-else-if="rangeSummary" class="task-modal__summary">{{ rangeSummary }}</p>

        <p v-if="task.completedDate" class="task-modal__done">
          <Icon name="mdi:check-circle-outline" size="14" />
          Завершена: {{ completedText }}
        </p>
      </form>

      <PagesCabinetBoardsTaskSubtasks :task="task" />
      <PagesCabinetBoardsTaskComments :task-id="task.id" />
      <PagesCabinetBoardsTaskLog :task-id="task.id" @view-all="onViewLog" />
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
import { BOARD_TASK_PRIORITY_DEFAULT, type BoardTaskPriority } from 'shared/types/boards'
import {
  BOARD_TASK_DUE_PRESETS,
  formatBoardDayLong,
  getBoardTaskDateError,
  getBoardTaskDeadlineState,
  getBoardTaskDuePresetDay,
  getBoardTaskFinishText,
  getBoardTaskRangeSummary,
  normalizeBoardDayKey,
  todayMskDayKey
} from 'shared/utils/boardTaskDates'

const props = defineProps<{ taskId: number | null }>()

const emit = defineEmits<{
  close: []
  /** «Показать в журнале доски» — открыть боковую панель журнала с фильтром по задаче */
  'view-log': [payload: { id: number; title: string }]
}>()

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
  /** Приоритет по шкале 0..10 (0 — «не задан») */
  priority: BOARD_TASK_PRIORITY_DEFAULT as BoardTaskPriority,
  /** ID исполнителей задачи (порядок назначения сохраняется) */
  assigneeIds: [] as number[],
  /** Дата начала ('YYYY-MM-DD'; пусто — не задана) */
  startDate: '',
  dueDate: ''
})

/** Сегодняшний день по МСК — обновляем при открытии задачи (пресеты и «осталось» не устареют) */
const todayDay = ref(todayMskDayKey())

/** Пресеты срока: «Сегодня» / «Завтра» / «+7 дн.» / «+30 дн.» */
const duePresets = BOARD_TASK_DUE_PRESETS

watch(
  () => props.taskId,
  () => {
    const current = task.value
    if (!current) return
    todayDay.value = todayMskDayKey()
    form.title = current.title
    form.description = current.description ?? ''
    form.columnId = current.columnId ?? store.columns[0]?.id ?? 0
    form.priority = current.priority
    // `?? []` — страховка от снапшота, загруженного до появления исполнителей
    form.assigneeIds = (current.assignees ?? []).map(assignee => assignee.id)
    form.startDate = normalizeBoardDayKey(current.startDate)
    form.dueDate = normalizeBoardDayKey(current.dueDate)
  },
  { immediate: true }
)

/** Срок не может быть раньше даты начала (та же проверка, что на сервере) */
const dateError = computed(() => getBoardTaskDateError(form.startDate, form.dueDate))

const canSubmit = computed(() => form.title.trim().length > 0 && !dateError.value)

/** Состояние срока по текущим значениям формы (для подсказок у полей) */
const formDateState = computed(() =>
  getBoardTaskDeadlineState({ startDate: form.startDate, dueDate: form.dueDate }, todayDay.value)
)

const startDateTitle = computed(() =>
  form.startDate ? `Начало: ${formatBoardDayLong(form.startDate)}` : 'Дата начала'
)

const dueDateTitle = computed(() => {
  if (!form.dueDate) return 'Срок'
  const base = `Срок: ${formatBoardDayLong(form.dueDate)}`
  return formDateState.value.label ? `${base} · ${formDateState.value.label}` : base
})

/** Сводка периода под полями: «Длительность: 9 дней · Осталось 8 дней» */
const rangeSummary = computed(() => {
  // Для завершённых задач статус показывает отдельная строка «Завершена…»
  if (task.value?.completedDate) return ''
  return getBoardTaskRangeSummary({ startDate: form.startDate, dueDate: form.dueDate }, todayDay.value)
})

/** «в срок» / «с опозданием на 2 дня» — для строки «Завершена…» */
const finishText = computed(() =>
  task.value ? getBoardTaskFinishText({ dueDate: task.value.dueDate, completedDate: task.value.completedDate }) : ''
)

/** Строка «Пн, 12 января 2026 · в срок» для завершённой задачи */
const completedText = computed(() => {
  const value = task.value?.completedDate
  if (!value) return ''
  const base = formatBoardDayLong(value)
  return finishText.value ? `${base} · ${finishText.value}` : base
})

/** День срока по пресету (не раньше даты начала) */
function presetDay(days: number): string {
  return getBoardTaskDuePresetDay(days, form.startDate, todayDay.value)
}

function applyDuePreset(days: number): void {
  if (!canEdit.value) return
  form.dueDate = presetDay(days)
}

function applyDuePresetEqualStart(): void {
  if (!canEdit.value || !form.startDate) return
  form.dueDate = form.startDate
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
      assigneeIds: [...form.assigneeIds],
      startDate: form.startDate || null,
      dueDate: form.dueDate || null,
      ...(movedToColumn ? { columnId: form.columnId } : {})
    })
    // При переносе в другую колонку задача встаёт в начало — перечитываем порядок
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

/** Переход из «Истории» задачи в общий журнал доски (фильтр по задаче) */
function onViewLog(): void {
  const current = task.value
  if (!current) return
  emit('view-log', { id: current.id, title: current.title })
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
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;

    // Колонка + две даты (начало / срок) в одну строку — колонка чуть шире
    &--3 {
      grid-template-columns: minmax(0, 1.2fr) repeat(2, minmax(0, 1fr));
    }

    @media (max-width: 640px) {
      grid-template-columns: 1fr;
    }
  }

  // Строка пресетов срока: подпись + чипы «Сегодня / Завтра / +7 дн. / +30 дн. / = начало»
  &__presets {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    margin-top: -4px;
  }

  &__presets-label {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
  }

  &__preset {
    padding: 3px 9px;
    background: var(--crm-bg-elevated);
    border: 1px solid var(--crm-border);
    border-radius: 999px;
    color: var(--crm-text-muted);
    font-size: var(--crm-text-xs);
    font-family: inherit;
    line-height: 1.3;
    cursor: pointer;
    transition: var(--crm-transition);

    &:hover:not(:disabled) {
      border-color: var(--crm-accent-border);
      background: var(--crm-accent-dim);
      color: var(--crm-accent);
    }

    &--active {
      border-color: var(--crm-accent-border);
      background: var(--crm-accent-dim);
      color: var(--crm-accent);
    }

    &:disabled {
      cursor: default;
      opacity: 0.5;
    }
  }

  // Ошибка диапазона дат: «Срок не может быть раньше даты начала»
  &__error {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: -4px 0 0;
    font-size: var(--crm-text-sm);
    color: var(--crm-danger);
  }

  // Сводка периода: «Длительность: 9 дней · Осталось 8 дней»
  &__summary {
    margin: -4px 0 0;
    font-size: var(--crm-text-sm);
    color: var(--crm-text-muted);
  }

  // Поле даты с ошибкой диапазона (перекрывает рамку .crm-input)
  &__input--invalid {
    border-color: var(--crm-danger);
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
