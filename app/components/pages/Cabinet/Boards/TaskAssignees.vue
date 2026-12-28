<!-- app/components/pages/Cabinet/Boards/TaskAssignees.vue -->
<!--
  👥 Мультивыбор исполнителей задачи: чипы выбранных + выпадающий список с поиском
  по имени/логину (чекбоксы). Справочник — `store.assignees` (GET /api/boards/assignees).
  Уже назначенные, но недоступные в справочнике пользователи (заблокирован/удалён)
  берутся из пропа `known` (например, `task.assignees`), чтобы чип не потерял имя.
  `v-model` — массив ID в порядке назначения (максимум — `BOARD_TASK_ASSIGNEES_MAX`).
-->
<template>
  <div ref="root" class="task-assignees">
    <div
      class="task-assignees__field"
      :class="{
        'task-assignees__field--open': open,
        'task-assignees__field--disabled': disabled
      }"
      :role="disabled ? undefined : 'button'"
      :tabindex="disabled ? undefined : 0"
      @click="toggle"
      @keydown.enter.prevent="toggle"
      @keydown.space.prevent="toggle"
    >
      <span v-if="selected.length === 0" class="task-assignees__empty">{{ emptyText }}</span>

      <span
        v-for="assignee in selected"
        :key="assignee.id"
        class="task-assignees__chip"
        :title="chipTitle(assignee)"
      >
        <Icon name="mdi:account-outline" size="12" />
        {{ assigneeLabel(assignee) }}
        <button
          v-if="!disabled"
          type="button"
          class="task-assignees__chip-x"
          :title="`Убрать: ${assigneeLabel(assignee)}`"
          @click.stop="remove(assignee.id)"
        >
          <Icon name="mdi:close" size="11" />
        </button>
      </span>

      <Icon class="task-assignees__arrow" name="mdi:chevron-down" size="16" />
    </div>

    <div v-if="open" class="task-assignees__panel" @click.stop>
      <div class="task-assignees__search">
        <Icon name="mdi:magnify" size="14" />
        <input
          ref="searchInput"
          v-model="query"
          class="task-assignees__search-input"
          type="text"
          placeholder="Поиск по имени или логину"
          maxlength="100"
        />
      </div>

      <ul class="task-assignees__list">
        <li v-for="user in filtered" :key="user.id">
          <label
            class="task-assignees__option"
            :class="{ 'task-assignees__option--disabled': !isSelected(user.id) && limitReached }"
          >
            <input
              type="checkbox"
              :checked="isSelected(user.id)"
              :disabled="!isSelected(user.id) && limitReached"
              @change="toggleUser(user.id)"
            />
            <span class="task-assignees__option-name">{{ assigneeLabel(user) }}</span>
            <span class="task-assignees__option-login">{{ user.login }}</span>
          </label>
        </li>
        <li v-if="filtered.length === 0" class="task-assignees__none">Никого не найдено</li>
      </ul>

      <p v-if="limitReached" class="task-assignees__hint">
        Назначено максимум исполнителей ({{ max }})
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useBoardsStore } from 'stores/boards'
import { BOARD_TASK_ASSIGNEES_MAX, type BoardAssigneeDto } from 'shared/types/boards'

const props = withDefaults(
  defineProps<{
    /** ID выбранных исполнителей (порядок назначения сохраняется) */
    modelValue: number[]
    /** Только просмотр (нет права boards:edit) */
    disabled?: boolean
    /** Известные исполнители задачи — для подписей недоступных в справочнике пользователей */
    known?: BoardAssigneeDto[]
    /** Максимум исполнителей */
    max?: number
  }>(),
  { disabled: false, known: () => [], max: BOARD_TASK_ASSIGNEES_MAX }
)

const emit = defineEmits<{
  'update:modelValue': [value: number[]]
}>()

const store = useBoardsStore()

const root = ref<HTMLElement | null>(null)
const searchInput = ref<HTMLInputElement | null>(null)
const open = ref(false)
const query = ref('')

/** Справочник + известные из задачи (по ID, без дублей) */
const dictionary = computed<BoardAssigneeDto[]>(() => {
  const map = new Map<number, BoardAssigneeDto>()
  for (const item of props.known) map.set(item.id, item)
  for (const item of store.assignees) map.set(item.id, item)
  return [...map.values()]
})

const selected = computed<BoardAssigneeDto[]>(() =>
  props.modelValue.map(
    id =>
      dictionary.value.find(item => item.id === id) ?? {
        id,
        name: `Пользователь #${id}`,
        login: '',
        role: ''
      }
  )
)

const emptyText = computed(() =>
  props.disabled ? 'Не назначены' : 'Не назначены — нажмите, чтобы выбрать'
)

const limitReached = computed(() => props.modelValue.length >= props.max)

const filtered = computed<BoardAssigneeDto[]>(() => {
  const value = query.value.trim().toLowerCase()
  const list = store.assignees
  if (!value) return list
  return list.filter(
    user =>
      (user.name || '').toLowerCase().includes(value) ||
      (user.login || '').toLowerCase().includes(value)
  )
})

function assigneeLabel(user: BoardAssigneeDto): string {
  return user.name || user.login || `#${user.id}`
}

function chipTitle(user: BoardAssigneeDto): string {
  const parts = [user.name || user.login, user.login ? `@${user.login}` : '', user.role].filter(Boolean)
  return parts.join(' · ')
}

function isSelected(id: number): boolean {
  return props.modelValue.includes(id)
}

function toggle(): void {
  if (props.disabled) return
  open.value = !open.value
  if (open.value) nextTick(() => searchInput.value?.focus())
  else query.value = ''
}

function remove(id: number): void {
  if (props.disabled) return
  emit(
    'update:modelValue',
    props.modelValue.filter(item => item !== id)
  )
}

function toggleUser(id: number): void {
  if (props.disabled) return
  if (isSelected(id)) {
    remove(id)
    return
  }
  if (limitReached.value) return
  emit('update:modelValue', [...props.modelValue, id])
}

/** Закрытие панели при клике вне компонента (как в WorkSearchSelect) */
function handleClickOutside(event: MouseEvent): void {
  if (root.value && !root.value.contains(event.target as Node)) {
    open.value = false
    query.value = ''
  }
}

onMounted(() => document.addEventListener('click', handleClickOutside))
onBeforeUnmount(() => document.removeEventListener('click', handleClickOutside))

// Форму закрыли/заблокировали — панель не должна оставаться открытой
watch(
  () => props.disabled,
  value => {
    if (value) open.value = false
  }
)
</script>

<style lang="scss" scoped>
.task-assignees {
  position: relative;

  &__field {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    min-height: 36px;
    padding: 5px 28px 5px 8px;
    background: var(--crm-bg-elevated);
    border: 1px solid var(--crm-border);
    border-radius: var(--crm-radius-md);
    cursor: pointer;
    transition: var(--crm-transition);

    &:hover:not(&--disabled) {
      border-color: var(--crm-border-hover);
    }

    &--open {
      border-color: var(--crm-accent-border);
    }

    &--disabled {
      cursor: default;
      opacity: 0.7;
    }
  }

  &__empty {
    font-size: var(--crm-text-sm);
    color: var(--crm-text-muted);
  }

  &__chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    max-width: 100%;
    padding: 2px 6px;
    background: var(--crm-accent-dim);
    border: 1px solid var(--crm-accent-border);
    border-radius: 999px;
    font-size: var(--crm-text-xs);
    color: var(--crm-accent);

    > * {
      flex-shrink: 0;
    }
  }

  &__chip-x {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 15px;
    height: 15px;
    padding: 0;
    background: transparent;
    border: 0;
    border-radius: 50%;
    color: inherit;
    cursor: pointer;
    transition: var(--crm-transition);

    &:hover {
      background: var(--crm-accent-border);
      color: var(--crm-bg-base);
    }
  }

  &__arrow {
    position: absolute;
    top: 50%;
    right: 8px;
    transform: translateY(-50%);
    color: var(--crm-text-muted);
    pointer-events: none;
    transition: var(--crm-transition);
  }

  &__field--open &__arrow {
    transform: translateY(-50%) rotate(180deg);
  }

  &__panel {
    position: absolute;
    z-index: 20;
    top: calc(100% + 4px);
    left: 0;
    right: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px;
    background: var(--crm-bg-surface);
    border: 1px solid var(--crm-border-hover);
    border-radius: var(--crm-radius-md);
    box-shadow: 0 10px 24px rgba(0, 0, 0, 0.35);
  }

  &__search {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 8px;
    background: var(--crm-bg-elevated);
    border: 1px solid var(--crm-border);
    border-radius: var(--crm-radius-md);
    color: var(--crm-text-muted);
  }

  &__search-input {
    flex: 1;
    min-width: 0;
    padding: 6px 0;
    background: transparent;
    border: 0;
    outline: none;
    font-family: inherit;
    font-size: var(--crm-text-sm);
    color: var(--crm-text-primary);
  }

  &__list {
    display: flex;
    flex-direction: column;
    gap: 2px;
    max-height: 220px;
    margin: 0;
    padding: 0;
    list-style: none;
    overflow-y: auto;
    scrollbar-width: thin;
  }

  &__option {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 5px 6px;
    border-radius: var(--crm-radius-sm);
    font-size: var(--crm-text-sm);
    color: var(--crm-text-primary);
    cursor: pointer;
    transition: var(--crm-transition);

    &:hover {
      background: var(--crm-bg-overlay);
    }

    &--disabled {
      cursor: default;
      opacity: 0.5;
    }

    input {
      flex-shrink: 0;
      accent-color: var(--crm-accent);
      cursor: inherit;
    }
  }

  &__option-name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__option-login {
    flex-shrink: 0;
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
  }

  &__none,
  &__hint {
    margin: 0;
    padding: 4px 6px;
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
  }
}
</style>
