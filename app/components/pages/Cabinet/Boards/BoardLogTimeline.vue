<!-- app/components/pages/Cabinet/Boards/BoardLogTimeline.vue -->
<!--
  🧵 Лента журнала: группировка по дням (липкие заголовки «Сегодня» / «Вчера» / «27 декабря, сб»)
  и склейка серий одного автора по одной сущности (collapseBoardLogRuns) в одну карточку.
  Чистая логика группировки — shared/utils/boardLog.ts (покрыта тестами).
-->
<template>
  <div class="blog-timeline">
    <section v-for="day in days" :key="day.key" class="blog-timeline__day">
      <h5 class="blog-timeline__day-title">
        <span>{{ day.label }}</span>
        <span class="blog-timeline__day-count">{{ day.entries.length }}</span>
      </h5>

      <div class="blog-timeline__cards">
        <PagesCabinetBoardsBoardLogCard
          v-for="run in day.runs"
          :key="run.key"
          :run="run"
          @open-task="emit('open-task', $event)"
        />
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { collapseBoardLogRuns, groupBoardLogByDay } from 'shared/utils/boardLog'
import type { BoardLogEntryDto } from 'shared/types/boardLog'

const props = defineProps<{
  entries: BoardLogEntryDto[]
}>()

const emit = defineEmits<{
  'open-task': [taskId: number]
}>()

/** Дни → серии карточек */
const days = computed(() =>
  groupBoardLogByDay(props.entries).map(group => ({
    key: group.key,
    label: group.label,
    entries: group.items,
    runs: collapseBoardLogRuns(group.items)
  }))
)
</script>

<style lang="scss" scoped>
.blog-timeline {
  display: flex;
  flex-direction: column;
  gap: 14px;

  &__day {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  &__day-title {
    position: sticky;
    top: 0;
    z-index: 2;
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    padding: 4px 2px;
    background: var(--crm-bg-base);
    font-size: var(--crm-text-xs);
    font-weight: 700;
    letter-spacing: 0.02em;
    text-transform: uppercase;
    color: var(--crm-text-muted);
  }

  &__day-count {
    padding: 0 6px;
    border-radius: 8px;
    background: var(--crm-bg-overlay);
    border: 1px solid var(--crm-border);
    color: var(--crm-text-secondary);
    font-weight: 600;
    text-transform: none;
  }

  &__cards {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
}
</style>
