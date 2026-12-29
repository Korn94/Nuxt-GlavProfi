<!-- app/components/pages/Cabinet/Boards/BoardLogDrawer.vue -->
<!--
  🕘 Боковая панель «Журнал изменений доски».
  Навигация по изменениям (чтобы это не был сплошной список):
  - поиск по названию задачи/колонки + быстрый период + «Только мои»;
  - чипы сущностей со счётчиками (Задачи / Колонки / Доска / Подзадачи / Комментарии);
  - селекты «Автор» и «Действие»;
  - таймлайн по дням со склейкой серий (BoardLogTimeline);
  - обновление по realtime `board:changed`, пока панель открыта.
  Данные — GET /api/boards/:id/log (право boards:view).
-->
<template>
  <Teleport to="body">
    <Transition name="blog-drawer">
      <div
        v-if="visible"
        class="blog-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Журнал изменений доски"
        @click.self="emit('close')"
      >
        <aside class="blog-drawer__panel">
          <header class="blog-drawer__head">
            <h3 class="blog-drawer__title">
              <Icon name="mdi:history" size="18" />
              Журнал изменений
              <span v-if="total" class="blog-drawer__counter">{{ total }}</span>
            </h3>
            <div class="blog-drawer__head-actions">
              <button
                type="button"
                class="crm-btn crm-btn--ghost crm-btn--sm"
                :disabled="loading"
                @click="reload()"
              >
                <Icon name="mdi:refresh" size="14" :class="{ spin: loading }" />
                Обновить
              </button>
              <button type="button" class="crm-icon-btn" title="Закрыть" @click="emit('close')">
                <Icon name="mdi:close" size="16" />
              </button>
            </div>
          </header>

          <div class="blog-drawer__filters">
            <div class="blog-drawer__row">
              <label class="blog-drawer__search">
                <Icon name="mdi:magnify" size="15" />
                <input
                  v-model="search"
                  class="crm-input blog-drawer__search-input"
                  type="search"
                  placeholder="Поиск по названию задачи или колонки…"
                  maxlength="120"
                />
              </label>
              <div class="blog-drawer__chips" role="group" aria-label="Период">
                <button
                  v-for="period in BOARD_LOG_PERIODS"
                  :key="period.key"
                  type="button"
                  class="blog-chip"
                  :class="{ 'blog-chip--active': filters.period === period.key }"
                  @click="setFilter('period', period.key)"
                >
                  {{ period.label }}
                </button>
              </div>
            </div>

            <div class="blog-drawer__row">
              <div class="blog-drawer__chips" role="group" aria-label="Что показывать">
                <button
                  type="button"
                  class="blog-chip"
                  :class="{ 'blog-chip--active': filters.entity === null }"
                  @click="setFilter('entity', null)"
                >
                  Все
                  <span v-if="totalByEntity" class="blog-chip__count">{{ totalByEntity }}</span>
                </button>
                <button
                  v-for="item in BOARD_LOG_ENTITIES"
                  :key="item"
                  type="button"
                  class="blog-chip"
                  :class="{ 'blog-chip--active': filters.entity === item }"
                  @click="setFilter('entity', item)"
                >
                  <Icon :name="entityMeta(item).icon" size="13" />
                  {{ entityMeta(item).label }}
                  <span v-if="entityCounts && entityCounts[item]" class="blog-chip__count">
                    {{ entityCounts[item] }}
                  </span>
                </button>
              </div>
            </div>

            <div class="blog-drawer__row">
              <select
                class="crm-input blog-drawer__select"
                :value="filters.actorId ?? ''"
                aria-label="Автор"
                @change="onActorChange"
              >
                <option value="">Все авторы</option>
                <option v-for="actor in actors" :key="actor.id" :value="actor.id">
                  {{ actor.name }}
                </option>
              </select>
              <select
                class="crm-input blog-drawer__select"
                :value="filters.action ?? ''"
                aria-label="Действие"
                @change="onActionChange"
              >
                <option value="">Все действия</option>
                <option v-for="item in BOARD_LOG_ACTIONS" :key="item" :value="item">
                  {{ actionMeta(item).label }}
                </option>
              </select>
              <label
                class="blog-drawer__mine"
                :title="mineUserId ? 'Только мои события' : 'Войдите, чтобы фильтровать'"
              >
                <input
                  type="checkbox"
                  :checked="filters.onlyMine"
                  :disabled="!mineUserId"
                  @change="onMineChange"
                />
                Только мои
              </label>
              <button
                v-if="hasActiveFilters"
                type="button"
                class="crm-btn crm-btn--ghost crm-btn--sm"
                @click="onResetFilters"
              >
                <Icon name="mdi:filter-remove-outline" size="14" />
                Сбросить
              </button>
            </div>

            <div v-if="taskId" class="blog-drawer__task-filter">
              <Icon name="mdi:filter-variant" size="13" />
              Только по задаче<span v-if="taskTitle"> «{{ taskTitle }}»</span>
              <button type="button" class="blog-drawer__task-clear" @click="emit('clear-task')">
                показать всю доску
              </button>
            </div>
          </div>

          <div class="blog-drawer__body">
            <div v-if="loading && items.length === 0" class="blog-state">
              <Icon name="mdi:loading" class="spin" size="18" />
              <span>Загрузка журнала…</span>
            </div>

            <div v-else-if="error && items.length === 0" class="blog-state blog-state--error">
              <Icon name="mdi:alert-circle-outline" size="18" />
              <span>{{ error }}</span>
              <button type="button" class="crm-btn crm-btn--ghost crm-btn--sm" @click="reload()">
                Повторить
              </button>
            </div>

            <div v-else-if="items.length === 0" class="blog-state">
              <Icon name="mdi:history" size="22" />
              <span>{{ emptyText }}</span>
            </div>

            <template v-else>
              <PagesCabinetBoardsBoardLogTimeline :entries="items" @open-task="onOpenTask" />

              <div v-if="hasMore" class="blog-drawer__more">
                <button
                  type="button"
                  class="crm-btn crm-btn--ghost crm-btn--sm"
                  :disabled="loadingMore"
                  @click="loadMore()"
                >
                  <Icon v-if="loadingMore" name="mdi:loading" class="spin" size="14" />
                  {{
                    loadingMore
                      ? 'Загрузка…'
                      : `Показать ещё (${Math.max(total - items.length, 0)})`
                  }}
                </button>
              </div>
            </template>
          </div>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useAuthStore } from 'stores/auth'
import {
  BOARD_LOG_ACTIONS,
  BOARD_LOG_ENTITIES,
  BOARD_LOG_ENTITY_META,
  BOARD_LOG_ACTION_META
} from 'shared/constants/boardLog'
import type { BoardLogAction, BoardLogEntity } from 'shared/constants/boardLog'
import { BOARD_LOG_PERIODS, useBoardLog } from '~/composables/boards/useBoardLog'

type SocketService = (typeof import('services/socket.service'))['socketService']

const props = defineProps<{
  visible: boolean
  boardId: number | null
  /** Показывать журнал только по одной задаче (переход из «Истории» задачи) */
  taskId?: number | null
  taskTitle?: string | null
}>()

const emit = defineEmits<{
  close: []
  'open-task': [taskId: number]
  'clear-task': []
}>()

const authStore = useAuthStore()
const { user } = storeToRefs(authStore)

const mineUserId = computed(() => (user.value?.id ? Number(user.value.id) : null))

const {
  items,
  total,
  hasMore,
  actors,
  entityCounts,
  loading,
  loadingMore,
  error,
  filters,
  hasActiveFilters,
  reload,
  loadMore,
  setFilter,
  resetFilters
} = useBoardLog({
  boardId: computed(() => (props.visible ? props.boardId : null)),
  taskId: computed(() => props.taskId ?? null),
  mineUserId
})

const emptyText = computed(() => {
  if (hasActiveFilters.value) return 'По выбранным фильтрам изменений нет'
  return 'Изменений пока нет — журнал заполнится, когда на доске что-то изменится'
})

/** Сумма по сущностям (для чипа «Все») */
const totalByEntity = computed(() => {
  const counts = entityCounts.value
  if (!counts) return 0
  return Object.values(counts).reduce((sum, value) => sum + (Number(value) || 0), 0)
})

function entityMeta(entity: BoardLogEntity) {
  return BOARD_LOG_ENTITY_META[entity]
}

function actionMeta(action: BoardLogAction) {
  return BOARD_LOG_ACTION_META[action]
}

// ── Поиск с дебаунсом ────────────────────────────────────────────────
const search = ref('')
let searchTimer: ReturnType<typeof setTimeout> | null = null

watch(search, value => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    setFilter('q', value.trim())
  }, 350)
})

// ── Обработчики селектов / чекбоксов ─────────────────────────────────
function onActorChange(event: Event): void {
  const value = Number((event.target as HTMLSelectElement).value)
  setFilter('actorId', Number.isInteger(value) && value > 0 ? value : null)
}

function onActionChange(event: Event): void {
  const value = (event.target as HTMLSelectElement).value
  setFilter('action', (value || null) as BoardLogAction | null)
}

function onMineChange(event: Event): void {
  setFilter('onlyMine', Boolean((event.target as HTMLInputElement).checked))
}

function onResetFilters(): void {
  search.value = ''
  resetFilters()
}

function onOpenTask(taskId: number): void {
  emit('open-task', taskId)
}

// ── Realtime: пока панель открыта, перечитываем журнал по board:changed ──
// Подписку на комнату доски держит страница (useBoardRealtime) — здесь только
// слушаем событие (свой subscribe/unsubscribe затронул бы общий сокет).
let socketService: SocketService | null = null
let realtimeTimer: ReturnType<typeof setTimeout> | null = null
let disposed = false

function onBoardChanged(raw: unknown): void {
  if (!props.visible) return
  const payload = raw as { boardId?: number } | null
  if (payload?.boardId && props.boardId && Number(payload.boardId) !== Number(props.boardId)) return
  if (realtimeTimer) clearTimeout(realtimeTimer)
  realtimeTimer = setTimeout(() => {
    void reload()
  }, 600)
}

onMounted(async () => {
  try {
    const module = await import('services/socket.service')
    if (disposed) return
    socketService = module.socketService
    socketService.on('board:changed', onBoardChanged)
  } catch (error) {
    console.warn('[BoardLog] ⚠️ Не удалось подписаться на board:changed:', error)
  }
})

onBeforeUnmount(() => {
  disposed = true
  if (searchTimer) clearTimeout(searchTimer)
  if (realtimeTimer) clearTimeout(realtimeTimer)
  socketService?.off('board:changed', onBoardChanged)
})
</script>

<style lang="scss" scoped>
.blog-drawer {
  position: fixed;
  inset: 0;
  z-index: 130;
  display: flex;
  justify-content: flex-end;
  background: rgba(0, 0, 0, 0.55);

  &__panel {
    width: min(620px, 100vw);
    height: 100%;
    display: flex;
    flex-direction: column;
    background: var(--crm-bg-base);
    border-left: 1px solid var(--crm-border);
    box-shadow: var(--crm-shadow-lg);
  }

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 14px 16px;
    border-bottom: 1px solid var(--crm-border);
    background: var(--crm-bg-surface);
    flex-shrink: 0;
  }

  &__title {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    font-size: var(--crm-text-md);
    font-weight: 600;
    color: var(--crm-text-primary);
  }

  &__counter {
    padding: 1px 7px;
    border-radius: 999px;
    background: var(--crm-bg-overlay);
    border: 1px solid var(--crm-border);
    color: var(--crm-text-muted);
    font-size: var(--crm-text-xs);
    font-weight: 600;
  }

  &__head-actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  &__filters {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px 16px;
    border-bottom: 1px solid var(--crm-border);
    background: var(--crm-bg-surface);
    flex-shrink: 0;
  }

  &__row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  &__search {
    flex: 1 1 220px;
    min-width: 180px;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 8px;
    background: var(--crm-bg-elevated);
    border: 1px solid var(--crm-border);
    border-radius: var(--crm-radius-md);
    color: var(--crm-text-muted);
    height: 32px;
  }

  &__search-input {
    flex: 1;
    min-width: 0;
    border: none !important;
    background: transparent !important;
    padding: 0 !important;
    height: 30px;
    font-size: var(--crm-text-sm);
  }

  &__chips {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }

  &__select {
    width: auto;
    min-width: 140px;
    height: 32px;
    font-size: var(--crm-text-sm);
  }

  &__mine {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: var(--crm-text-sm);
    color: var(--crm-text-secondary);
    cursor: pointer;
    white-space: nowrap;
  }

  &__task-filter {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 8px;
    border-radius: var(--crm-radius-md);
    background: var(--crm-accent-dim);
    border: 1px solid var(--crm-accent-border);
    color: var(--crm-accent);
    font-size: var(--crm-text-xs);
    align-self: flex-start;
  }

  &__task-clear {
    padding: 0;
    background: none;
    border: none;
    color: inherit;
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }

  &__body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 12px 16px 20px;
    scrollbar-width: thin;
    scrollbar-color: var(--crm-bg-overlay) transparent;
  }

  &__more {
    display: flex;
    justify-content: center;
    padding-top: 14px;
  }
}

.blog-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--crm-border);
  background: var(--crm-bg-elevated);
  color: var(--crm-text-secondary);
  font-size: var(--crm-text-xs);
  font-family: inherit;
  line-height: 1.3;
  cursor: pointer;
  transition: var(--crm-transition);

  &:hover {
    border-color: var(--crm-accent-border);
    color: var(--crm-text-primary);
  }

  &--active {
    background: var(--crm-accent-dim);
    border-color: var(--crm-accent-border);
    color: var(--crm-accent);
  }

  &__count {
    padding: 0 5px;
    border-radius: 8px;
    background: var(--crm-bg-overlay);
    border: 1px solid var(--crm-border);
    color: var(--crm-text-muted);
    font-size: 10px;
    font-weight: 700;
  }
}

.blog-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 40px 16px;
  text-align: center;
  font-size: var(--crm-text-sm);
  color: var(--crm-text-muted);

  &--error {
    color: var(--crm-danger);
  }
}

.blog-drawer-enter-active,
.blog-drawer-leave-active {
  transition: opacity 0.2s ease;
}

.blog-drawer-enter-active .blog-drawer__panel,
.blog-drawer-leave-active .blog-drawer__panel {
  transition: transform 0.24s cubic-bezier(0.4, 0, 0.2, 1);
}

.blog-drawer-enter-from,
.blog-drawer-leave-to {
  opacity: 0;
}

.blog-drawer-enter-from .blog-drawer__panel,
.blog-drawer-leave-to .blog-drawer__panel {
  transform: translateX(24px);
}

.spin {
  animation: blog-log-spin 1s linear infinite;
}

@keyframes blog-log-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
