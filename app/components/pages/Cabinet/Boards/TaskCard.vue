<!-- app/components/pages/Cabinet/Boards/TaskCard.vue -->
<!--
  🃏 Карточка задачи на канбане: заголовок, период (начало → срок) с подсказкой состояния срока
  («Осталось 3 дня» / «Просрочено 2 дня» / «Срок сегодня»), прогресс подзадач и шкала приоритета
  (тонкая линия из 10 прямоугольников внизу карточки — TaskPriorityScale).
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

    <div v-if="datesText || deadline.label || subtasksTotal > 0" class="task-card__meta">
      <span
        v-if="datesText"
        class="task-card__dates"
        :class="`task-card__dates--${deadline.tone}`"
        :title="deadline.tooltip"
      >
        <Icon :name="datesIcon" size="12" />
        {{ datesText }}
      </span>

      <span
        v-if="deadline.label"
        class="task-card__deadline"
        :class="`task-card__deadline--${deadline.tone}`"
        :title="deadline.tooltip"
      >
        {{ deadline.label }}
      </span>

      <span v-if="subtasksTotal > 0" class="task-card__subtasks">
        <Icon name="mdi:checkbox-marked-circle-outline" size="12" />
        {{ subtasksDone }}/{{ subtasksTotal }}
      </span>
    </div>

    <PagesCabinetBoardsTaskPriorityScale class="task-card__priority" variant="bar" :model-value="task.priority" />
  </article>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { BoardTaskWithSubtasksDto } from 'shared/types/boards'
import {
  getBoardTaskDatesIcon,
  getBoardTaskDatesText,
  getBoardTaskDeadlineState
} from 'shared/utils/boardTaskDates'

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

const subtasksTotal = computed(() => props.task.subtasks.length)
const subtasksDone = computed(() => props.task.subtasks.filter(item => item.isCompleted).length)

const isCompleted = computed(() => Boolean(props.task.completedDate))

/**
 * Состояние срока (тон + подпись + тултип). Пересчитывается при изменении задачи;
 * «сегодня» берётся по МСК (см. shared/utils/boardTaskDates).
 */
const deadline = computed(() => getBoardTaskDeadlineState(props.task))

/** Период одной строкой: «12.01 → 20.01» / «с 12.01» / «до 20.01» */
const datesText = computed(() => getBoardTaskDatesText(props.task))

/** Иконка периода: обе даты / только начало / только срок */
const datesIcon = computed(() => getBoardTaskDatesIcon(props.task))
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

  // Шкала приоритета (10 прямоугольников) — тонкая линия внизу карточки
  &__priority {
    margin-top: 2px;
  }

  &__dates,
  &__deadline,
  &__subtasks {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
  }

  // Период «12.01 → 20.01»: краснеет при просрочке, зелёный у завершённой задачи
  &__dates {
    &--overdue {
      color: var(--crm-danger);
    }

    &--today {
      color: var(--crm-warning);
    }
  }

  // Чип состояния срока: «Осталось 3 дня» / «Просрочено 2 дня» / «Срок сегодня»
  &__deadline {
    padding: 1px 6px;
    border-radius: 999px;
    font-weight: 600;
    white-space: nowrap;

    &--overdue {
      color: var(--crm-danger);
      background: var(--crm-danger-dim);
    }

    &--today {
      color: var(--crm-warning);
      background: var(--crm-warning-dim);
    }

    &--soon {
      color: var(--crm-accent);
      background: var(--crm-accent-dim);
    }

    &--planned {
      color: var(--crm-text-muted);
      background: var(--crm-bg-overlay);
    }

    &--done {
      color: var(--crm-success);
      background: var(--crm-success-dim);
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
