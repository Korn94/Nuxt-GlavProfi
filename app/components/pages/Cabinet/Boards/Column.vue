<!-- app/components/pages/Cabinet/Boards/Column.vue -->
<!--
  🧱 Колонка канбана: шапка (точка-индикатор типа колонки, счётчик), быстрое добавление задачи
  (с необязательными приоритетом 0..10 — 0 «не задан», исполнителями, датой начала и сроком, кнопка — над списком)
  и список задач с drag & drop и кнопками быстрого завершения / возврата на прежнее место
  (завершение можно отменить и из тоста — кнопка «Отменить»).
  Даты: срок не может быть раньше даты начала (подсветка + блокировка «Добавить»),
  пресеты срока («Сегодня / Завтра / +7 дн. / = начало») — см. shared/utils/boardTaskDates.
-->
<template>
  <section class="kb-col" :class="`kb-col--${column.kind}`">
    <header class="kb-col__head">
      <span v-if="canDrag" class="kb-col__grip" title="Перетащить колонку">
        <Icon name="mdi:drag-vertical" size="16" />
      </span>

      <div class="kb-col__title">
        <span
          class="kb-col__kind"
          :title="kindLabel"
          :aria-label="kindLabel"
          role="img"
        />
        <span class="kb-col__name">{{ column.name }}</span>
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

    <button v-if="canCreate && !creating" class="kb-col__add" @click="startCreate">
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
      <div class="crm-field">
        <label class="crm-field__label">Приоритет</label>
        <PagesCabinetBoardsTaskPriorityScale v-model="newPriority" variant="slider" />
      </div>
      <div class="crm-field">
        <label class="crm-field__label">Исполнители</label>
        <PagesCabinetBoardsTaskAssignees v-model="newAssigneeIds" />
      </div>
      <!-- Даты компактно, одной строкой и без подписей: начало → срок -->
      <div class="kb-col__dates">
        <label
          class="kb-col__date"
          :class="{
            'kb-col__date--set': Boolean(newStartDate),
            'kb-col__date--invalid': Boolean(dateError)
          }"
          :title="startDateTitle"
        >
          <Icon name="mdi:calendar-start" size="13" />
          <input
            v-model="newStartDate"
            class="kb-col__date-input"
            type="date"
            :max="newDueDate || undefined"
            aria-label="Дата начала"
          />
        </label>
        <label
          class="kb-col__date"
          :class="{
            'kb-col__date--set': Boolean(newDueDate),
            'kb-col__date--invalid': Boolean(dateError)
          }"
          :title="dueDateTitle"
        >
          <Icon name="mdi:calendar-end" size="13" />
          <input
            v-model="newDueDate"
            class="kb-col__date-input"
            type="date"
            :min="newStartDate || undefined"
            aria-label="Срок"
          />
        </label>
      </div>

      <!-- Пресеты срока: от сегодняшнего дня, но не раньше даты начала -->
      <div class="kb-col__presets">
        <button
          v-for="preset in duePresets"
          :key="preset.key"
          type="button"
          class="kb-col__preset"
          :class="{ 'kb-col__preset--active': newDueDate === presetDay(preset.days) }"
          :title="`Срок: ${formatBoardDayLong(presetDay(preset.days))}`"
          @click="applyDuePreset(preset.days)"
        >
          {{ preset.label }}
        </button>
        <button
          v-if="newStartDate"
          type="button"
          class="kb-col__preset"
          :class="{ 'kb-col__preset--active': newDueDate === newStartDate }"
          title="Поставить срок равным дате начала"
          @click="applyDuePresetEqualStart"
        >
          = начало
        </button>
      </div>

      <p v-if="dateError" class="kb-col__error">
        <Icon name="mdi:alert-circle-outline" size="12" />
        {{ dateError }}
      </p>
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
        :quick-action="quickActionOf(task)"
        :quick-hint="quickHintOf(task)"
        :pending="pendingTaskId === task.id"
        @open="emit('open-task', task.id)"
        @quick-action="runQuickAction(task.id, quickActionOf(task))"
      />
    </VueDraggable>

    <p v-if="!creating && tasksModel.length === 0" class="kb-col__empty">Задач нет</p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { VueDraggable } from 'vue-draggable-plus'
import { useBoardsStore } from 'stores/boards'
import { usePermissions } from '~/composables/usePermissions'
import { useNotifications } from '~/composables/useNotifications'
import { BOARD_TASK_PRIORITY_DEFAULT } from 'shared/types/boards'
import type { BoardColumnDto, BoardTaskWithSubtasksDto } from 'shared/types/boards'
import {
  BOARD_TASK_DUE_PRESETS,
  formatBoardDayLong,
  getBoardTaskDateError,
  getBoardTaskDeadlineState,
  getBoardTaskDuePresetDay,
  todayMskDayKey
} from 'shared/utils/boardTaskDates'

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

/** Завершающая колонка доски: перенос в неё = «задача завершена» (`completedDate` ставит сервер) */
const doneColumn = computed(() => store.columns.find(column => column.kind === 'done') ?? null)

/** Первая незавершающая колонка — куда «вернуть в работу» задачу из завершающей */
const restoreColumn = computed(() => store.columns.find(column => column.kind !== 'done') ?? null)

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
/** Приоритет новой задачи (0..10; 0 — «не задан», его же ставит ползунок в позицию 0) */
const newPriority = ref(BOARD_TASK_PRIORITY_DEFAULT)
/** ID исполнителей новой задачи (необязательно) */
const newAssigneeIds = ref<number[]>([])
/** Дата начала новой задачи ('YYYY-MM-DD'; пусто — не задана) */
const newStartDate = ref('')
/** Дедлайн новой задачи ('YYYY-MM-DD'; пусто — без срока) */
const newDueDate = ref('')
const creatingTask = ref(false)

/** Сегодняшний день по МСК — обновляем при открытии формы, чтобы пресеты не устарели */
const todayDay = ref(todayMskDayKey())

/** В колонке показываем только первые три пресета: «Сегодня», «Завтра», «+7 дн.» */
const duePresets = BOARD_TASK_DUE_PRESETS.slice(0, 3)

/** Срок не может быть раньше даты начала (та же проверка, что на сервере) */
const dateError = computed(() => getBoardTaskDateError(newStartDate.value, newDueDate.value))

const canSubmit = computed(() => newTitle.value.trim().length > 0 && !dateError.value)

/** Состояние срока для подсказки у поля «Срок» («Осталось 3 дня» / «Просрочено 2 дня») */
const dateState = computed(() =>
  getBoardTaskDeadlineState(
    { startDate: newStartDate.value, dueDate: newDueDate.value },
    todayDay.value
  )
)

const startDateTitle = computed(() =>
  newStartDate.value ? `Начало: ${formatBoardDayLong(newStartDate.value)}` : 'Дата начала'
)

const dueDateTitle = computed(() => {
  if (!newDueDate.value) return 'Срок'
  const base = `Срок: ${formatBoardDayLong(newDueDate.value)}`
  return dateState.value.label ? `${base} · ${dateState.value.label}` : base
})

/** День срока по пресету (не раньше даты начала) */
function presetDay(days: number): string {
  return getBoardTaskDuePresetDay(days, newStartDate.value, todayDay.value)
}

function applyDuePreset(days: number): void {
  newDueDate.value = presetDay(days)
}

function applyDuePresetEqualStart(): void {
  if (!newStartDate.value) return
  newDueDate.value = newStartDate.value
}

function resetCreateForm(): void {
  newTitle.value = ''
  newPriority.value = BOARD_TASK_PRIORITY_DEFAULT
  newAssigneeIds.value = []
  newStartDate.value = ''
  newDueDate.value = ''
}

function startCreate(): void {
  creating.value = true
  todayDay.value = todayMskDayKey()
  resetCreateForm()
}

function cancelCreate(): void {
  creating.value = false
  resetCreateForm()
}

async function submitCreate(): Promise<void> {
  if (!canSubmit.value || creatingTask.value) return
  creatingTask.value = true
  try {
    await store.createTask({
      title: newTitle.value.trim(),
      columnId: props.column.id,
      priority: newPriority.value,
      assigneeIds: [...newAssigneeIds.value],
      startDate: newStartDate.value || null,
      dueDate: newDueDate.value || null
    })
    resetCreateForm()
    creating.value = false
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось создать задачу')
  } finally {
    creatingTask.value = false
  }
}

// ── Быстрое завершение / возврат задачи ────────────────────────────
type QuickAction = 'complete' | 'restore'

/** ID задачи, для которой сейчас выполняется быстрое действие (кнопка показывает спиннер) */
const pendingTaskId = ref<number | null>(null)

/** Задача завершена: есть `completedDate` или она лежит в завершающей колонке */
function isTaskCompleted(task: BoardTaskWithSubtasksDto): boolean {
  return (
    Boolean(task.completedDate) ||
    (doneColumn.value !== null && task.columnId === doneColumn.value.id)
  )
}

/**
 * Завершённая задача — можно «вернуть» на прежнее место; остальные — «завершить».
 * Кнопка «Завершить» есть всегда (даже если завершающей колонки ещё нет) — тогда она
 * показывает подсказку, как её назначить, чтобы фича была обнаружима.
 */
function quickActionOf(task: BoardTaskWithSubtasksDto): QuickAction | null {
  if (!canEdit.value) return null
  if (isTaskCompleted(task)) {
    const target = restoreColumn.value
    return target && target.id !== task.columnId ? 'restore' : null
  }
  return 'complete'
}

/** Колонка, похожая на завершающую по названию (когда тип «Завершающая» ещё не задан) */
const DONE_COLUMN_NAME_RE = /^(готово|выполнено|завершено|сделано|done)$/i
const doneColumnByName = computed(() => {
  const columns = [...store.columns].reverse()
  return columns.find(column => DONE_COLUMN_NAME_RE.test(column.name.trim())) ?? null
})

/** Подсказка кнопки «Завершить», когда на доске не назначена завершающая колонка */
const quickHint = computed(() => {
  if (doneColumn.value) return null
  const guess = doneColumnByName.value
  return guess
    ? `Колонка «${guess.name}» не помечена завершающей — откройте её настройки и выберите тип «Завершающая»`
    : 'На доске нет завершающей колонки — задайте тип «Завершающая» в настройках колонки'
})

/** Подсказка — только для «Завершить» (у «Вернуть» остаётся стандартный title) */
function quickHintOf(task: BoardTaskWithSubtasksDto): string | null {
  return quickActionOf(task) === 'complete' ? quickHint.value : null
}

/** Сколько показывать тост «Задача завершена» с кнопкой «Отменить», мс */
const UNDO_TOAST_MS = 15_000

/** Сервер ответил 409: прежнее место задачи неизвестно (истёк срок / рестарт / колонку удалили) */
function isRestoreUnavailable(error: any): boolean {
  const status = error?.statusCode ?? error?.status ?? error?.data?.statusCode
  return Number(status) === 409
}

type RestoreResult = 'place' | 'column' | null

/**
 * Вернуть завершённую задачу: на прежнее место — в ту же колонку и на ту же позицию
 * (пока сервер это помнит, см. service.ts → restoreTaskPlace), а если уже не помнит —
 * в первую незавершающую колонку (прежнее поведение).
 * null — возвращать нечего (задача уже не завершена / нет куда возвращать).
 */
async function restoreCompletedTask(taskId: number): Promise<RestoreResult> {
  try {
    await store.restoreTask(taskId)
    return 'place'
  } catch (error: any) {
    if (!isRestoreUnavailable(error)) throw error
    // Повторный клик «Отменить» (или задачу уже вернул другой пользователь) — не двигаем
    const task = store.taskById(taskId)
    if (!task || !isTaskCompleted(task)) return null
    const target = restoreColumn.value
    if (!target) return null
    // Завершённость сбрасывает сервер (перенос из done), задача встаёт в начало колонки
    await store.updateTask(taskId, { columnId: target.id })
    return 'column'
  }
}

/**
 * Завершить задачу (перенос в завершающую колонку) и показать тост с «Отменить»:
 * случайно нажатая галочка отменяется одним кликом — задача вернётся туда, где стояла.
 */
async function completeTask(taskId: number): Promise<void> {
  const target = doneColumn.value
  if (!target) {
    notifications.warning(quickHint.value ?? 'На доске нет завершающей колонки')
    return
  }
  const title = store.taskById(taskId)?.title ?? ''
  // Завершённость определяется типом колонки: перенос в done ставит completedDate
  // (делает сервер, service.ts → updateTask)
  await store.updateTask(taskId, { columnId: target.id })
  // Перенос в другую колонку ставит задачу в начало — перечитываем порядок
  await store.refreshSnapshot()
  notifications.show({
    type: 'success',
    title: 'Задача завершена',
    message: title,
    duration: UNDO_TOAST_MS,
    actions: [{ text: 'Отменить', onClick: () => void undoComplete(taskId) }]
  })
}

/** «Отменить» из тоста после завершения — вернуть задачу на прежнее место */
async function undoComplete(taskId: number): Promise<void> {
  try {
    const result = await restoreCompletedTask(taskId)
    await store.refreshSnapshot()
    if (result === 'place') notifications.success('Задача возвращена на прежнее место')
    else if (result === 'column') notifications.success('Задача возвращена в работу')
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось вернуть задачу')
  }
}

async function runQuickAction(taskId: number, action: QuickAction | null): Promise<void> {
  if (!action || pendingTaskId.value !== null) return
  pendingTaskId.value = taskId
  try {
    if (action === 'complete') {
      await completeTask(taskId)
      return
    }
    // «Вернуть»: прежнее место (колонка + позиция), иначе — первая незавершающая колонка
    const result = await restoreCompletedTask(taskId)
    // Перенос в другую колонку меняет порядок — перечитываем снапшот
    await store.refreshSnapshot()
    if (result === 'place') notifications.success('Задача возвращена на прежнее место')
    else if (result === 'column') notifications.success('Задача возвращена в работу')
    else if (!restoreColumn.value) {
      notifications.warning('На доске нет незавершающей колонки — задачу некуда вернуть')
    }
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось переместить задачу')
  } finally {
    pendingTaskId.value = null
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
      background: var(--crm-success);
    }
  }

  &--doing {
    .kb-col__kind {
      background: var(--crm-warning);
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

  // Точка-индикатор типа колонки: Начало (accent) / В работе (warning) / Финал (success)
  &__kind {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    flex-shrink: 0;
    background: var(--crm-accent);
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
    margin: 8px 8px 0;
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
    padding: 8px 8px 0;
  }

  &__form-actions {
    display: flex;
    justify-content: flex-end;
    gap: 6px;
  }

  // Компактная строка дат быстрого создания: два поля без строки-подписи
  &__dates {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px;
  }

  // Пресеты срока («Сегодня» / «Завтра» / «+7 дн.» / «= начало»)
  &__presets {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  &__preset {
    padding: 3px 7px;
    background: var(--crm-bg-elevated);
    border: 1px solid var(--crm-border);
    border-radius: 999px;
    color: var(--crm-text-muted);
    font-size: var(--crm-text-xs);
    font-family: inherit;
    line-height: 1.3;
    cursor: pointer;
    transition: var(--crm-transition);

    &:hover {
      border-color: var(--crm-accent-border);
      background: var(--crm-accent-dim);
      color: var(--crm-accent);
    }

    &--active {
      border-color: var(--crm-accent-border);
      background: var(--crm-accent-dim);
      color: var(--crm-accent);
    }
  }

  // Ошибка диапазона дат: «Срок не может быть раньше даты начала»
  &__error {
    display: flex;
    align-items: center;
    gap: 4px;
    margin: 0;
    font-size: var(--crm-text-xs);
    color: var(--crm-danger);
  }

  // Поле даты: иконка-смысл (начало / срок) внутри рамки, без лейбла
  &__date {
    display: flex;
    align-items: center;
    gap: 3px;
    min-width: 0;
    padding: 0 5px;
    background: var(--crm-bg-elevated);
    border: 1px solid var(--crm-border-hover);
    border-radius: var(--crm-radius-md);
    color: var(--crm-text-muted);
    cursor: pointer;
    transition: var(--crm-transition);

    &:focus-within {
      border-color: var(--crm-accent);
      box-shadow: 0 0 0 3px var(--crm-accent-dim);
    }

    // Дата задана — иконка подсвечивается акцентом
    &--set {
      color: var(--crm-accent);
    }

    // Срок раньше даты начала — поле и иконка красные
    &--invalid {
      border-color: var(--crm-danger);
      color: var(--crm-danger);
    }
  }

  &__date-input {
    flex: 1;
    min-width: 0;
    padding: 6px 0;
    background: transparent;
    border: none;
    outline: none;
    color: var(--crm-text-primary);
    font-size: var(--crm-text-sm);
    font-family: var(--crm-font-sans);
    cursor: pointer;

    // Нативный значок календаря ужимаем — в узкой колонке важнее сама дата
    &::-webkit-calendar-picker-indicator {
      margin-left: 0;
      padding: 0;
      transform: scale(0.85);
    }
  }
}
</style>
