<!-- app/components/pages/Cabinet/Boards/TaskLog.vue -->
<!--
  🕘 «История» задачи в модалке: журнал изменений ТОЛЬКО по этой задаче
  (GET /api/boards/:id/log?taskId=…). Секция свёрнута и грузится лениво —
  как комментарии. «Показать все в журнале» открывает боковую панель доски
  с фильтром по задаче.
-->
<template>
  <section class="tlog">
    <button
      type="button"
      class="tlog__toggle"
      :aria-expanded="expanded"
      @click="toggle"
    >
      <Icon name="mdi:history" size="16" />
      <span class="tlog__toggle-label">История изменений</span>
      <span v-if="total || items.length" class="tlog__counter">{{ total || items.length }}</span>
      <Icon
        :name="expanded ? 'mdi:chevron-up' : 'mdi:chevron-down'"
        size="16"
        class="tlog__chevron"
      />
    </button>

    <div v-if="expanded" class="tlog__body">
      <div v-if="loading && items.length === 0" class="tlog__state">
        <Icon name="mdi:loading" class="spin" size="14" />
        <span>Загрузка…</span>
      </div>

      <p v-else-if="error" class="tlog__state tlog__state--error">{{ error }}</p>

      <p v-else-if="items.length === 0" class="tlog__state">По этой задаче изменений пока нет</p>

      <template v-else>
        <PagesCabinetBoardsBoardLogTimeline :entries="items" />

        <div class="tlog__actions">
          <button
            v-if="hasMore"
            type="button"
            class="crm-btn crm-btn--ghost crm-btn--sm"
            :disabled="loadingMore"
            @click="loadMore()"
          >
            <Icon v-if="loadingMore" name="mdi:loading" class="spin" size="14" />
            {{ loadingMore ? 'Загрузка…' : 'Показать ещё' }}
          </button>
          <button type="button" class="crm-btn crm-btn--ghost crm-btn--sm" @click="emit('view-all')">
            <Icon name="mdi:open-in-new" size="14" />
            Показать в журнале доски
          </button>
        </div>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useBoardsStore } from 'stores/boards'
import { useBoardLog } from '~/composables/boards/useBoardLog'

const props = defineProps<{ taskId: number }>()

const emit = defineEmits<{ 'view-all': [] }>()

const store = useBoardsStore()

const expanded = ref(false)

/**
 * Ленивая загрузка: пока секция свёрнута, boardId = null и журнал не запрашивается.
 * Раскрытие меняет boardId (null → id) — композабл сам перечитывает ленту.
 */
const boardId = computed(() => (expanded.value ? store.currentBoard?.id ?? null : null))

const { items, total, hasMore, loading, loadingMore, error, loadMore } = useBoardLog({
  boardId,
  taskId: computed(() => props.taskId),
  pageSize: 20
})

function toggle(): void {
  expanded.value = !expanded.value
}
</script>

<style lang="scss" scoped>
.tlog {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 12px;
  border-top: 1px solid var(--crm-border);

  &__toggle {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    align-self: flex-start;
    padding: 4px 8px;
    margin-left: -8px;
    background: transparent;
    border: none;
    border-radius: var(--crm-radius-md);
    color: var(--crm-text-primary);
    font: inherit;
    font-size: var(--crm-text-md);
    font-weight: 600;
    cursor: pointer;
    transition: var(--crm-transition);

    &:hover {
      background: var(--crm-bg-elevated);
    }
  }

  &__counter {
    padding: 1px 6px;
    border-radius: 999px;
    background: var(--crm-bg-overlay);
    border: 1px solid var(--crm-border);
    color: var(--crm-text-muted);
    font-size: var(--crm-text-xs);
    font-weight: 600;
  }

  &__chevron {
    color: var(--crm-text-muted);
  }

  &__body {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  &__state {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    font-size: var(--crm-text-sm);
    color: var(--crm-text-disabled);

    &--error {
      color: var(--crm-danger);
    }
  }

  &__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
}

.spin {
  animation: tlog-spin 1s linear infinite;
}

@keyframes tlog-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
