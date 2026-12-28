<!-- app/components/pages/Cabinet/Boards/TaskCard.vue -->
<!--
  🃏 Карточка задачи на канбане: заголовок, приоритет, срок, прогресс подзадач.
  Клик — открыть модалку задачи (её показывает Board.vue).
  Быстрое действие в шапке (`quickAction`): завершить задачу / вернуть в работу —
  обрабатывает колонка (перенос между колонками, см. Column.vue).
-->
<template>
  <article class="task-card" :class="{ 'task-card--done': isCompleted }" @click="emit('open')">
    <div class="task-card__head">
      <h4 class="task-card__title">{{ task.title }}</h4>

      <button
        v-if="quickAction"
        class="crm-icon-btn task-card__quick"
        :class="`task-card__quick--${quickAction}`"
        :title="quickTooltip"
        :disabled="pending"
        @click.stop="emit('quick-action')"
      >
        <Icon v-if="pending" name="mdi:loading" class="spin" size="14" />
        <template v-else-if="quickAction === 'restore'">
          <span class="task-card__quick-ico task-card__quick-ico--idle">
            <Icon name="mdi:check-circle-outline" size="15" />
          </span>
          <span class="task-card__quick-ico task-card__quick-ico--hover">
            <Icon name="mdi:undo-variant" size="15" />
          </span>
        </template>
        <Icon v-else name="mdi:check-circle-outline" size="15" />
      </button>
    </div>

    <p v-if="task.description" class="task-card__desc">{{ task.description }}</p>

    <div class="task-card__meta">
      <span class="task-card__priority" :class="`task-card__priority--${task.priority}`">
        {{ priorityLabel }}
      </span>

      <span
        v-if="task.dueDate"
        class="task-card__due"
        :class="{ 'task-card__due--overdue': isOverdue }"
      >
        <Icon name="mdi:calendar-outline" size="12" />
        {{ formatDate(task.dueDate) }}
      </span>

      <span v-if="subtasksTotal > 0" class="task-card__subtasks">
        <Icon name="mdi:checkbox-marked-circle-outline" size="12" />
        {{ subtasksDone }}/{{ subtasksTotal }}
      </span>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { BoardTaskWithSubtasksDto } from 'shared/types/boards'

const props = defineProps<{
  task: BoardTaskWithSubtasksDto
  /** Быстрое действие: 'complete' — в завершающую колонку, 'restore' — вернуть в работу */
  quickAction?: 'complete' | 'restore' | null
  /** Подсказка вместо стандартного title (например, «нет завершающей колонки») */
  quickHint?: string | null
  /** Запрос быстрого действия выполняется — кнопка блокируется */
  pending?: boolean
}>()

const emit = defineEmits<{
  open: []
  'quick-action': []
}>()

/** Подсказка кнопки быстрого действия (показывается только при заданном quickAction) */
const quickTitle = computed(() =>
  props.quickAction === 'restore' ? 'Вернуть в работу' : 'Завершить задачу'
)

const quickTooltip = computed(() => props.quickHint || quickTitle.value)

const PRIORITY_LABELS: Record<string, string> = {
  low: 'Низкий',
  medium: 'Средний',
  high: 'Высокий',
  urgent: 'Срочно'
}

const priorityLabel = computed(() => PRIORITY_LABELS[props.task.priority] ?? props.task.priority)

const subtasksTotal = computed(() => props.task.subtasks.length)
const subtasksDone = computed(() => props.task.subtasks.filter(item => item.isCompleted).length)

const isCompleted = computed(() => Boolean(props.task.completedDate))

/** 'YYYY-MM-DD HH:MM:SS' / ISO → 'DD.MM.YYYY' */
function formatDate(value: string | null): string {
  if (!value) return ''
  const datePart = value.slice(0, 10)
  const [year, month, day] = datePart.split('-')
  if (!year || !month || !day) return datePart
  return `${day}.${month}.${year}`
}

const isOverdue = computed(() => {
  const value = props.task.dueDate
  if (!value || isCompleted.value) return false
  return value.slice(0, 10) < new Date().toISOString().slice(0, 10)
})
</script>

<style lang="scss" scoped>
.task-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 10px;
  background: var(--crm-bg-elevated);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);
  cursor: pointer;
  transition: var(--crm-transition);

  &:hover {
    border-color: var(--crm-accent-border);
    background: var(--crm-bg-overlay);
  }

  &--done {
    opacity: 0.75;

    .task-card__title {
      text-decoration: line-through;
    }
  }

  &__head {
    display: flex;
    align-items: flex-start;
    gap: 6px;
  }

  &__title {
    flex: 1;
    min-width: 0;
    margin: 0;
    font-size: var(--crm-text-md);
    font-weight: 500;
    color: var(--crm-text-primary);
    word-break: break-word;
  }

  &__quick {
    margin: -2px -2px 0 0;

    &--complete:hover {
      background: var(--crm-success-dim);
      border-color: rgba(61, 214, 140, 0.3);
      color: var(--crm-success);
    }

    // Завершённая задача: в покое — зелёная галочка (иконка как у кнопки «Завершить»)
    &--restore {
      color: var(--crm-success);

      .task-card__quick-ico--hover {
        display: none;
      }
    }

    &:disabled {
      cursor: default;
      opacity: 0.6;
    }
  }

  &__quick-ico {
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  // Завершённая задача: при наведении на карточку галочка меняется на иконку возврата
  &:hover &__quick--restore,
  &__quick--restore:focus-visible {
    color: var(--crm-text-primary);

    .task-card__quick-ico--idle {
      display: none;
    }

    .task-card__quick-ico--hover {
      display: inline-flex;
    }
  }

  &__quick--restore:hover {
    background: var(--crm-bg-overlay);
    border-color: var(--crm-border-hover);
    color: var(--crm-text-primary);
  }

  &__desc {
    margin: 0;
    font-size: var(--crm-text-sm);
    color: var(--crm-text-muted);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  &__meta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
  }

  &__priority {
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    padding: 1px 6px;
    border-radius: 10px;
    background: var(--crm-bg-overlay);
    color: var(--crm-text-muted);

    &--low {
      background: var(--crm-info-dim);
      color: var(--crm-info);
    }

    &--high {
      background: var(--crm-warning-dim);
      color: var(--crm-warning);
    }

    &--urgent {
      background: var(--crm-danger-dim);
      color: var(--crm-danger);
    }
  }

  &__due,
  &__subtasks {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
  }

  &__due--overdue {
    color: var(--crm-danger);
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
