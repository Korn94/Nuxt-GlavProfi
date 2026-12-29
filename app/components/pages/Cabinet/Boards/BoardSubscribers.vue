<!-- app/components/pages/Cabinet/Boards/BoardSubscribers.vue -->
<!--
  👥 Список подписчиков доски — секция «Подписки на доску» в настройках доски.

  API:
  - GET    /api/boards/:id/subscribers           — список (право boards:view);
  - POST   /api/boards/:id/subscribers {userId}  — добавить (право boards:edit);
  - DELETE /api/boards/:id/subscribers/:userId   — убрать (право boards:edit).
  Своя подписка (колокольчик в шапке доски) — PUT /api/boards/:id/subscription.

  Кандидаты в подписчики — справочник `store.assignees` (GET /api/boards/assignees)
  минус уже подписанные. Счётчик синхронизируется со снапшотом доски.
-->
<template>
  <div class="bsubs">
    <div v-if="loading && items.length === 0" class="bsubs__state">
      <Icon name="mdi:loading" size="14" class="spin" />
      Загрузка подписчиков…
    </div>

    <div v-else-if="items.length === 0" class="bsubs__state bsubs__state--empty">
      <Icon name="mdi:account-group-outline" size="22" />
      <span>
        Пока никто не подписан. Быстрая подписка — колокольчик в шапке доски.
      </span>
    </div>

    <ul v-else class="bsubs__list">
      <li v-for="item in items" :key="item.userId" class="bsubs__row">
        <span class="bsubs__avatar">
          <Icon name="mdi:account-outline" size="14" />
        </span>
        <span class="bsubs__text">
          <span class="bsubs__name">
            {{ item.name }}
            <span
              v-if="item.source === 'auto'"
              class="bsubs__badge"
              title="Автоподписка: создатель доски или автор задачи"
            >
              авто
            </span>
          </span>
          <span class="bsubs__meta">{{ item.login }}</span>
        </span>
        <button
          v-if="canEdit"
          type="button"
          class="crm-icon-btn bsubs__remove"
          :disabled="saving"
          :title="`Убрать из подписчиков: ${item.name}`"
          @click="remove(item)"
        >
          <Icon name="mdi:close" size="14" />
        </button>
      </li>
    </ul>

    <div v-if="canEdit" class="bsubs__add">
      <select
        v-model="selectedUserId"
        class="bsubs__select"
        :disabled="saving || candidates.length === 0"
      >
        <option :value="null">
          {{ candidates.length === 0 ? 'Некого добавить' : 'Добавить подписчика…' }}
        </option>
        <option v-for="user in candidates" :key="user.id" :value="user.id">
          {{ user.name }} ({{ user.login }})
        </option>
      </select>
      <button
        type="button"
        class="crm-btn crm-btn--ghost crm-btn--sm"
        :disabled="saving || selectedUserId == null"
        @click="add()"
      >
        <Icon name="mdi:account-plus-outline" size="14" />
        Добавить
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useApi } from '~/composables/useApi'
import { useBoardsStore } from 'stores/boards'
import { usePermissions } from '~/composables/usePermissions'
import { useNotifications } from '~/composables/useNotifications'
import type {
  BoardSubscriberAddResponse,
  BoardSubscriberDto,
  BoardSubscriberRemoveResponse,
  BoardSubscribersResponse
} from 'shared/types/boardSubscriptions'

const props = defineProps<{
  boardId: number
}>()

const api = useApi()
const store = useBoardsStore()
const notifications = useNotifications()
const { can } = usePermissions()

const items = ref<BoardSubscriberDto[]>([])
const loading = ref(false)
const saving = ref(false)
const selectedUserId = ref<number | null>(null)

const canEdit = computed(() => can('boards', 'edit'))

/** Кого можно добавить: справочник исполнителей минус уже подписанные */
const candidates = computed(() => {
  const subscribed = new Set(items.value.map(item => item.userId))
  return store.assignees.filter(user => !subscribed.has(user.id))
})

/** Счётчик подписчиков в снапшоте доски (шапка/настройки) держим синхронным */
function syncSnapshotCount(total: number): void {
  const snap = store.snapshot
  if (!snap || snap.board.id !== props.boardId) return
  store.snapshot = { ...snap, board: { ...snap.board, subscribersCount: total } }
}

async function load(): Promise<void> {
  if (loading.value) return
  loading.value = true
  try {
    const res = await api.get<BoardSubscribersResponse>(
      `/api/boards/${props.boardId}/subscribers`
    )
    items.value = res.items
    syncSnapshotCount(res.total)
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось загрузить подписчиков')
  } finally {
    loading.value = false
  }
}

async function add(): Promise<void> {
  const userId = selectedUserId.value
  if (userId == null || saving.value) return
  saving.value = true
  try {
    const res = await api.post<BoardSubscriberAddResponse>(
      `/api/boards/${props.boardId}/subscribers`,
      { userId }
    )
    if (!items.value.some(item => item.userId === res.item.userId)) {
      items.value = [...items.value, res.item]
    }
    selectedUserId.value = null
    syncSnapshotCount(res.total)
    notifications.success(`Пользователь «${res.item.name}» теперь подписан на доску`, 'Готово')
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось добавить подписчика')
  } finally {
    saving.value = false
  }
}

async function remove(item: BoardSubscriberDto): Promise<void> {
  if (saving.value) return
  saving.value = true
  try {
    const res = await api.delete<BoardSubscriberRemoveResponse>(
      `/api/boards/${props.boardId}/subscribers/${item.userId}`
    )
    items.value = items.value.filter(row => row.userId !== item.userId)
    syncSnapshotCount(res.total)
    notifications.success(`Пользователь «${item.name}» больше не подписан на доску`, 'Готово')
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось убрать подписчика')
  } finally {
    saving.value = false
  }
}

/** Справочник исполнителей нужен для выбора (ошибка не критична) */
function ensureAssignees(): void {
  store.fetchAssignees().catch(() => undefined)
}

watch(
  () => props.boardId,
  () => {
    selectedUserId.value = null
    load().catch(() => undefined)
  }
)

onMounted(() => {
  ensureAssignees()
  load().catch(() => undefined)
})
</script>

<style lang="scss" scoped>
.bsubs {
  display: flex;
  flex-direction: column;
  gap: 10px;

  &__state {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 14px 10px;
    border-radius: var(--crm-radius-md);
    background: var(--crm-bg-elevated);
    border: 1px dashed var(--crm-border);
    color: var(--crm-text-muted);
    font-size: var(--crm-text-xs);
    text-align: center;
  }

  &__list {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  &__row {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 7px 0;
    border-top: 1px solid var(--crm-border);

    &:first-child {
      border-top: none;
      padding-top: 0;
    }

    &:last-child {
      padding-bottom: 0;
    }
  }

  &__avatar {
    width: 26px;
    height: 26px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    border-radius: 50%;
    background: var(--crm-bg-overlay);
    color: var(--crm-text-muted);
  }

  &__text {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
    flex: 1;
  }

  &__name {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    font-size: var(--crm-text-sm);
    color: var(--crm-text-primary);
  }

  &__badge {
    padding: 1px 6px;
    border-radius: 8px;
    background: var(--crm-bg-overlay);
    border: 1px solid var(--crm-border);
    color: var(--crm-text-muted);
    font-size: 10px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.02em;
  }

  &__meta {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__remove {
    flex-shrink: 0;

    &:disabled {
      opacity: 0.5;
      cursor: default;
    }
  }

  &__add {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  &__select {
    flex: 1;
    min-width: 0;
    height: 30px;
    padding: 0 8px;
    border-radius: var(--crm-radius-md);
    border: 1px solid var(--crm-border);
    background: var(--crm-bg-elevated);
    color: var(--crm-text-primary);
    font-size: var(--crm-text-xs);
    font-family: inherit;

    &:disabled {
      opacity: 0.6;
    }
  }
}

.spin {
  animation: bsubs-spin 1s linear infinite;
}

@keyframes bsubs-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
