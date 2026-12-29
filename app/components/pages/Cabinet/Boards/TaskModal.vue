<!-- app/components/pages/Cabinet/Boards/TaskModal.vue -->
<!--
  🗒️ Модалка задачи — компактная карточка в две колонки:
  • слева — заголовок (крупное поле без лейбла) + описание, ниже секции подзадач, комментариев и истории;
  • справа — липкая панель метаданных: приоритет (шкала 0..10 с ползунком, 0 — «не задан»),
    исполнители (мультивыбор), колонка, даты начала/срока, пресеты срока и сводка периода.
  Секции подзадач/комментариев содержат собственные <form>, поэтому лежат ВНЕ формы полей
  (у внешней формы `display: contents` — её блоки участвуют в сетке карточки).
  Задача берётся из снапшота стора по `taskId`,
  поэтому изменения из других вкладок подхватываются автоматически.
  Даты: срок не может быть раньше даты начала (подсветка + блокировка «Сохранить»),
  пресеты срока («Сегодня / Завтра / +7 дн. / +30 дн. / = начало») и сводка периода
  («Длительность: 9 дней · Осталось 8 дней») — см. shared/utils/boardTaskDates.
  Кнопка «Сохранить» закрывает модалку (при ошибке сохранения — остаётся открытой).
-->
<template>
  <PagesCabinetUiModal
    :visible="Boolean(task)"
    :title="task ? 'Задача' : ''"
    size="xl"
    @update:visible="value => !value && emit('close')"
  >
    <div v-if="task" class="task-modal">
      <!-- Форма — «обёртка» полей (display: contents): её блоки участвуют в сетке карточки -->
      <form class="task-modal__form" @submit.prevent="save">
        <!-- Левая колонка: заголовок и описание (без лейблов — как в карточке) -->
        <div class="task-modal__head">
          <input
            v-model="form.title"
            class="task-modal__title"
            type="text"
            maxlength="255"
            placeholder="Название задачи"
            aria-label="Название задачи"
            :disabled="!canEdit"
          />
          <textarea
            v-model="form.description"
            class="task-modal__desc"
            rows="3"
            placeholder="Описание…"
            aria-label="Описание задачи"
            :disabled="!canEdit"
          />
        </div>

        <!-- Правая колонка: панель метаданных (липнет к верху при скролле секций) -->
        <aside class="task-modal__side">
          <div class="crm-field">
            <span class="crm-field__label">Приоритет</span>
            <PagesCabinetBoardsTaskPriorityScale
              v-model="form.priority"
              variant="slider"
              :disabled="!canEdit"
            />
          </div>

          <!-- Исполнители — выше остальных полей: панель поиска не упирается в низ модалки -->
          <div class="crm-field">
            <span class="crm-field__label">Исполнители</span>
            <PagesCabinetBoardsTaskAssignees
              v-model="form.assigneeIds"
              :disabled="!canEdit"
              :known="task.assignees"
            />
          </div>

          <div class="crm-field">
            <span class="crm-field__label">Колонка</span>
            <select
              v-model="form.columnId"
              class="crm-input task-modal__control"
              :disabled="!canEdit"
            >
              <option v-for="column in store.columns" :key="column.id" :value="column.id">
                {{ column.name }}
              </option>
            </select>
          </div>

          <div class="crm-field">
            <!-- Начало и срок — в одну строку панели -->
            <div class="task-modal__dates">
              <label class="crm-field">
                <span class="crm-field__label">Начало</span>
                <input
                  v-model="form.startDate"
                  class="crm-input task-modal__control"
                  :class="{ 'task-modal__input--invalid': Boolean(dateError) }"
                  type="date"
                  :max="form.dueDate || undefined"
                  :disabled="!canEdit"
                  :title="startDateTitle"
                />
              </label>

              <label class="crm-field">
                <span class="crm-field__label">Срок</span>
                <input
                  v-model="form.dueDate"
                  class="crm-input task-modal__control"
                  :class="{ 'task-modal__input--invalid': Boolean(dateError) }"
                  type="date"
                  :min="form.startDate || undefined"
                  :disabled="!canEdit"
                  :title="dueDateTitle"
                />
              </label>
            </div>

            <!-- Быстрые пресеты срока: от сегодняшнего дня, но не раньше даты начала -->
            <div v-if="canEdit" class="task-modal__presets">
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
                  'task-modal__preset--active':
                    Boolean(form.startDate) && form.dueDate === form.startDate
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
          </div>
        </aside>
      </form>

      <!-- Левая колонка: секции задачи (вне формы — у них свои формы добавления) -->
      <div class="task-modal__main">
        <PagesCabinetBoardsTaskSubtasks :task="task" />
        <PagesCabinetBoardsTaskComments :task-id="task.id" />
        <PagesCabinetBoardsTaskLog :task-id="task.id" @view-all="onViewLog" />
      </div>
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
      <button
        type="button"
        class="crm-btn crm-btn--ghost crm-btn--sm task-modal__follow"
        :class="{ 'task-modal__follow--active': task.isSubscribed }"
        :disabled="store.taskSubscriptionSaving === task.id"
        :title="followTitle"
        :aria-pressed="task.isSubscribed"
        @click="toggleFollow"
      >
        <Icon :name="task.isSubscribed ? 'mdi:bell-ring' : 'mdi:bell-outline'" size="14" />
        {{ task.isSubscribed ? 'Вы следите' : 'Следить' }}
      </button>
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
    // Сохранено — модалка закрывается (при ошибке остаётся открытой, введённые данные не теряются)
    emit('close')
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

/** Подсказка колокольчика слежения за задачей */
const followTitle = computed(() => {
  const current = task.value
  if (!current) return ''
  return current.isSubscribed
    ? 'Вы следите за задачей (уведомления о комментариях, сроке, завершении) — нажмите, чтобы отписаться'
    : 'Следить за задачей: получать уведомления о комментариях, сроке и завершении'
})

/**
 * Следить / перестать следить за задачей (колокольчик в футере).
 * Подписка даёт уведомления помимо персональных оснований (исполнитель/автор);
 * назначение и удаление задачи подписчикам задачи не шлём.
 */
async function toggleFollow(): Promise<void> {
  const current = task.value
  if (!current || store.taskSubscriptionSaving !== null) return
  try {
    const res = await store.setTaskSubscription(current.id, !current.isSubscribed)
    if (!res) return
    notifications.success(
      res.subscribed ? 'Вы следите за задачей' : 'Вы больше не следите за задачей',
      'Готово'
    )
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось изменить подписку на задачу')
  }
}
</script>

<style lang="scss" scoped>
.task-modal {
  // Компактная карточка в две колонки: слева — контент задачи, справа — панель метаданных
  display: grid;
  grid-template-columns: minmax(0, 1fr) 304px;
  grid-template-areas:
    'head side'
    'main side';
  gap: 16px 20px;

  // Форма — только «обёртка» полей: её блоки (head / side) сами размещаются в сетке карточки
  &__form {
    display: contents;
  }

  // ── Левая колонка: заголовок и описание ────────────────────────────
  &__head {
    grid-area: head;
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
  }

  // Заголовок карточки: крупное поле без рамки, подсветка — только на наведении/фокусе
  &__title {
    width: 100%;
    padding: 2px 8px;
    background: transparent;
    border: 1px solid transparent;
    border-radius: var(--crm-radius-md);
    color: var(--crm-text-primary);
    font-family: inherit;
    font-size: 18px;
    font-weight: 600;
    line-height: 1.35;
    outline: none;
    transition: var(--crm-transition);

    &::placeholder {
      color: var(--crm-text-disabled);
      font-weight: 500;
    }

    &:hover:not(:disabled) {
      border-color: var(--crm-border);
    }

    &:focus {
      border-color: var(--crm-accent-border);
      background: var(--crm-bg-elevated);
    }

    &:disabled {
      opacity: 0.75;
      cursor: default;
    }
  }

  &__desc {
    width: 100%;
    min-height: 56px;
    // Тот же левый отступ 8px, что и у заголовка — тексты полей выровнены
    padding: 8px;
    background: var(--crm-bg-elevated);
    border: 1px solid var(--crm-border);
    border-radius: var(--crm-radius-md);
    color: var(--crm-text-primary);
    font-family: inherit;
    font-size: var(--crm-text-base);
    line-height: 1.5;
    outline: none;
    resize: vertical;
    transition: var(--crm-transition);

    &::placeholder {
      color: var(--crm-text-disabled);
    }

    &:hover:not(:disabled) {
      border-color: var(--crm-border-hover);
    }

    &:focus {
      border-color: var(--crm-accent);
      box-shadow: 0 0 0 3px var(--crm-accent-dim);
    }

    &:disabled {
      opacity: 0.75;
      resize: none;
    }
  }

  // ── Правая колонка: панель метаданных ──────────────────────────────
  // Липнет к верху при скролле секций (сетка отдаёт ей высоту обеих строк)
  &__side {
    grid-area: side;
    align-self: start;
    position: sticky;
    top: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
    padding-left: 20px;
    border-left: 1px solid var(--crm-border);
  }

  // Компактные контролы панели (колонка / даты) — меньше вертикальный паддинг
  &__control {
    padding: 7px 8px;
    font-size: var(--crm-text-base);
  }

  // Начало и срок — в одну строку панели
  &__dates {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;

    // Вложенные label-поля не должны раздувать колонки
    .crm-field {
      min-width: 0;
    }

    input {
      min-width: 0;
    }
  }

  // ── Левая колонка: секции задачи (подзадачи / комментарии / история) ──
  &__main {
    grid-area: main;
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
  }

  // Секции в карточке — чуть плотнее, чем в остальных местах
  &__main :deep(.tsub),
  &__main :deep(.tcom),
  &__main :deep(.tlog) {
    padding-top: 10px;
  }

  // Чипы пресетов срока: «Сегодня / Завтра / +7 дн. / +30 дн. / = начало»
  &__presets {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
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
    margin: 0;
    font-size: var(--crm-text-sm);
    color: var(--crm-danger);
  }

  // Сводка периода: «Длительность: 9 дней · Осталось 8 дней»
  &__summary {
    margin: 0;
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

  // Колокольчик «следить за задачей»: активная подписка — акцентная
  &__follow--active {
    color: var(--crm-accent);
    border-color: var(--crm-accent-border);
    background: var(--crm-accent-dim);
  }

  &__spacer {
    flex: 1;
  }
}

// Узкие экраны: одна колонка — заголовок/описание, панель метаданных, затем секции
@media (max-width: 900px) {
  .task-modal {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas:
      'head'
      'side'
      'main';

    &__side {
      position: static;
      padding-left: 0;
      padding-top: 12px;
      border-left: none;
      border-top: 1px solid var(--crm-border);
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
