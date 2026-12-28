<!-- app/components/pages/Cabinet/Boards/BoardTabs.vue -->
<!--
  🗂️ Горизонтальное меню досок выбранной папки под шапкой страницы:
  быстрый переход между досками папки без сайдбара.
  Список — `store.boardsOfFolder(folderId)`, активная — `board` из URL.
-->
<template>
  <nav class="boards-tabs" aria-label="Доски папки">
    <button
      v-for="board in boards"
      :key="board.id"
      type="button"
      class="boards-tabs__btn"
      :class="{ 'boards-tabs__btn--active': board.id === activeBoardId }"
      :title="board.name"
      @click="emit('select-board', board.id)"
    >
      <Icon name="mdi:view-column-outline" size="14" />
      <span class="boards-tabs__name">{{ board.name }}</span>
    </button>
  </nav>
</template>

<script setup lang="ts">
import type { BoardDto } from 'shared/types/boards'

defineProps<{
  boards: BoardDto[]
  activeBoardId: number | null
}>()

const emit = defineEmits<{
  'select-board': [id: number]
}>()
</script>

<style lang="scss" scoped>
.boards-tabs {
  position: sticky;
  top: 52px;
  z-index: 9;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 8px 16px;
  background: var(--crm-bg-surface);
  border-bottom: 1px solid var(--crm-border);
  overflow-x: auto;
  scrollbar-width: none;
  flex-shrink: 0;

  &::-webkit-scrollbar {
    display: none;
  }

  &__btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 14px;
    border: 1px solid transparent;
    border-radius: var(--crm-radius-md);
    background: transparent;
    color: var(--crm-text-secondary);
    font-size: var(--crm-text-sm);
    font-weight: 500;
    font-family: inherit;
    white-space: nowrap;
    cursor: pointer;
    transition: var(--crm-transition);

    &:hover {
      background: var(--crm-bg-elevated);
      color: var(--crm-text-primary);
    }

    &--active {
      background: var(--crm-accent-dim);
      border-color: var(--crm-accent-border);
      color: var(--crm-accent);

      &:hover {
        background: var(--crm-accent-dim);
        color: var(--crm-accent);
      }
    }
  }

  &__name {
    max-width: 220px;
    overflow: hidden;
    text-overflow: ellipsis;
  }
}

// На мобиле учитываем высоту мобильной шапки (52px) + PageTitle (52px)
@media (max-width: 767.98px) {
  .boards-tabs {
    top: 104px;
    padding: 8px 12px;
  }
}
</style>
