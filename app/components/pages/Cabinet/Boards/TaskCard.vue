<!-- app/components/pages/Cabinet/Boards/TaskCard.vue -->
<!--
  🃏 Карточка задачи на канбане: заголовок, приоритет, срок, прогресс подзадач.
  Клик — открыть модалку задачи (её показывает Board.vue).
-->
<template>
  <article class="task-card" :class="{ 'task-card--done': isCompleted }" @click="emit('open')">
    <h4 class="task-card__title">{{ task.title }}</h4>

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

const props = defineProps<{ task: BoardTaskWithSubtasksDto }>()

const emit = defineEmits<{ open: [] }>()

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

  &__title {
    margin: 0;
    font-size: var(--crm-text-md);
    font-weight: 500;
    color: var(--crm-text-primary);
    word-break: break-word;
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
</style>
