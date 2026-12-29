<!-- app/components/pages/Cabinet/Boards/BoardLogCard.vue -->
<!--
  🕘 Карточка журнала: одна серия событий одного автора по одной сущности.
  Показывает автора, действие (иконка + цвет по тону), сущность (задачу можно открыть)
  и строки изменений «Поле: было → стало». Серия из нескольких событий (склейка в
  shared/utils/boardLog.ts → collapseBoardLogRuns) выводит строки с временем каждого.
-->
<template>
  <article class="blog-card" :class="`blog-card--${tone}`">
    <header class="blog-card__head">
      <span class="blog-card__avatar" aria-hidden="true">{{ initials }}</span>
      <span class="blog-card__actor">{{ actorName }}</span>
      <span class="blog-card__action">
        <Icon :name="actionMeta.icon" size="13" />
        {{ actionMeta.label }}
      </span>
      <time class="blog-card__time" :datetime="head.createdAt">{{ timeLabel }}</time>
    </header>

    <div class="blog-card__entity">
      <Icon :name="entityIcon" size="14" />
      <button
        v-if="taskId"
        type="button"
        class="blog-card__task"
        :title="`Открыть задачу «${entityTitle}»`"
        @click="emit('open-task', taskId)"
      >
        {{ entityTitle }}
      </button>
      <span v-else class="blog-card__title">{{ entityTitle }}</span>
      <span
        v-if="run.entries.length > 1"
        class="blog-card__repeat"
        :title="`Событий в серии: ${run.entries.length}`"
      >
        ×{{ run.entries.length }}
      </span>
    </div>

    <ul v-if="lines.length" class="blog-card__changes">
      <li v-for="line in lines" :key="line.key" class="blog-card__line">
        <span v-if="line.caption" class="blog-card__caption">{{ line.caption }}</span>
        <span class="blog-card__field">{{ line.field }}</span>
        <span
          v-if="line.from !== null"
          class="blog-card__from"
          :class="{ 'blog-card__from--strike': line.to !== null }"
        >
          {{ line.from }}
        </span>
        <Icon
          v-if="line.from !== null && line.to !== null"
          name="mdi:arrow-right-thin"
          size="14"
          class="blog-card__arrow"
        />
        <span v-if="line.to !== null" class="blog-card__to">{{ line.to }}</span>
      </li>
    </ul>
  </article>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  getBoardLogActionMeta,
  getBoardLogEntityIcon,
  getBoardLogEntityLabel,
  getBoardLogFieldLabel
} from 'shared/constants/boardLog'
import type { BoardLogRun } from 'shared/utils/boardLog'
import type { BoardLogEntryDto } from 'shared/types/boardLog'

const props = defineProps<{ run: BoardLogRun }>()

const emit = defineEmits<{ 'open-task': [taskId: number] }>()

/** Заглушка на случай пустой серии (страховка типов, в UI не попадает) */
const EMPTY_ENTRY: BoardLogEntryDto = {
  id: 0,
  boardId: 0,
  taskId: null,
  entity: 'board',
  entityId: null,
  entityTitle: null,
  action: 'updated',
  actor: null,
  changes: [],
  createdAt: new Date(0).toISOString()
}

const head = computed<BoardLogEntryDto>(() => props.run.entries[0] ?? EMPTY_ENTRY)

const actionMeta = computed(() => getBoardLogActionMeta(head.value.action))
const tone = computed(() => actionMeta.value.tone)
const entityIcon = computed(() => getBoardLogEntityIcon(head.value.entity))
const taskId = computed<number | null>(() => (head.value.taskId ? Number(head.value.taskId) : null))

const entityTitle = computed(() => {
  const title = (head.value.entityTitle ?? '').trim()
  if (title) return title
  return getBoardLogEntityLabel(head.value.entity)
})

const actorName = computed(() => head.value.actor?.name || 'Пользователь')

const initials = computed(() => {
  const parts = actorName.value.split(' ').filter(Boolean)
  if (parts.length === 0) return '?'
  return parts
    .slice(0, 2)
    .map(part => part[0] ?? '')
    .join('')
    .toUpperCase()
})

/** 'HH:MM' (локальное время) */
function timeOf(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

const timeLabel = computed(() => timeOf(head.value.createdAt))

interface LogLine {
  key: string
  caption: string | null
  field: string
  from: string | null
  to: string | null
}

/** Строки изменений всей серии (с подписью времени, если событий больше одного) */
const lines = computed<LogLine[]>(() => {
  const multiple = props.run.entries.length > 1
  const result: LogLine[] = []

  for (const entry of props.run.entries) {
    const entryMeta = getBoardLogActionMeta(entry.action)
    const caption = multiple ? `${timeOf(entry.createdAt)} · ${entryMeta.label}` : null

    if (entry.changes.length === 0) {
      result.push({
        key: `${entry.id}-noop`,
        caption,
        field: getBoardLogEntityLabel(entry.entity),
        from: null,
        to: entry.entityTitle || '—'
      })
      continue
    }

    entry.changes.forEach((change, index) => {
      result.push({
        key: `${entry.id}-${change.field}-${index}`,
        caption: index === 0 ? caption : null,
        field: getBoardLogFieldLabel(change.field),
        from: change.from,
        to: change.to
      })
    })
  }

  return result
})
</script>

<style lang="scss" scoped>
.blog-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  background: var(--crm-bg-surface);
  border: 1px solid var(--crm-border);
  border-left: 3px solid var(--crm-border);
  border-radius: var(--crm-radius-md);
  transition: var(--crm-transition);

  &:hover {
    border-color: var(--crm-border-hover);
  }

  &--success {
    border-left-color: var(--crm-success);
  }

  &--accent {
    border-left-color: var(--crm-accent);
  }

  &--danger {
    border-left-color: var(--crm-danger);
  }

  &__head {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  &__avatar {
    width: 22px;
    height: 22px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    background: var(--crm-accent-dim);
    border: 1px solid var(--crm-accent-border);
    color: var(--crm-accent);
    font-size: 10px;
    font-weight: 700;
    flex-shrink: 0;
  }

  &__actor {
    font-size: var(--crm-text-sm);
    font-weight: 600;
    color: var(--crm-text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__action {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 1px 7px;
    border-radius: 999px;
    background: var(--crm-bg-overlay);
    border: 1px solid var(--crm-border);
    color: var(--crm-text-secondary);
    font-size: var(--crm-text-xs);
    white-space: nowrap;
  }

  &__time {
    margin-left: auto;
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
    white-space: nowrap;
    flex-shrink: 0;
  }

  &__entity {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    font-size: var(--crm-text-sm);
    color: var(--crm-text-secondary);
  }

  &__task {
    padding: 0;
    background: none;
    border: none;
    color: var(--crm-accent);
    font: inherit;
    font-weight: 500;
    text-align: left;
    cursor: pointer;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;

    &:hover {
      text-decoration: underline;
    }
  }

  &__title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__repeat {
    padding: 0 5px;
    border-radius: 8px;
    background: var(--crm-accent-dim);
    border: 1px solid var(--crm-accent-border);
    color: var(--crm-accent);
    font-size: 10px;
    font-weight: 700;
    flex-shrink: 0;
  }

  &__changes {
    list-style: none;
    margin: 2px 0 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  &__line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    font-size: var(--crm-text-xs);
    color: var(--crm-text-secondary);
  }

  &__caption {
    color: var(--crm-text-muted);
    font-weight: 600;
    white-space: nowrap;
  }

  &__field {
    color: var(--crm-text-muted);
    white-space: nowrap;
  }

  &__from {
    color: var(--crm-text-muted);
    overflow-wrap: anywhere;

    &--strike {
      text-decoration: line-through;
    }
  }

  &__arrow {
    color: var(--crm-text-disabled);
    flex-shrink: 0;
  }

  &__to {
    color: var(--crm-text-primary);
    font-weight: 500;
    overflow-wrap: anywhere;
  }
}
</style>