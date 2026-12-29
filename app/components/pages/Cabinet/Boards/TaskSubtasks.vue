<!-- app/components/pages/Cabinet/Boards/TaskSubtasks.vue -->
<!--
  ☑️ Подзадачи задачи (плоские, одного уровня): отметка выполнения (клик по чекбоксу
  или по всей строке), переименование, удаление и добавление. Данные — из снапшота стора.
-->
<template>
  <section class="tsub">
    <header class="tsub__head">
      <h4 class="tsub__title">
        Подзадачи
        <span v-if="task.subtasks.length" class="tsub__counter">
          {{ doneCount }}/{{ task.subtasks.length }}
        </span>
      </h4>
    </header>

    <p v-if="task.subtasks.length === 0" class="tsub__empty">Подзадач пока нет</p>

    <ul v-else class="tsub__list">
      <!-- Клик по строке — как по чекбоксу (кнопки действий и режим переименования исключены) -->
      <li
        v-for="item in task.subtasks"
        :key="item.id"
        class="tsub__item"
        :class="{
          'tsub__item--done': item.isCompleted,
          'tsub__item--toggleable': canEdit && editingId !== item.id
        }"
        @click="onRowClick(item)"
      >
        <button
          class="tsub__check"
          :disabled="!canEdit"
          :title="item.isCompleted ? 'Снять отметку' : 'Отметить выполненной'"
          @click.stop="toggle(item)"
        >
          <Icon
            :name="item.isCompleted ? 'mdi:checkbox-marked' : 'mdi:checkbox-blank-outline'"
            size="16"
          />
        </button>

        <template v-if="editingId === item.id">
          <input
            v-model="editingTitle"
            class="crm-input tsub__input"
            type="text"
            maxlength="255"
            @keydown.enter.prevent="saveEdit(item)"
            @keydown.esc.prevent="cancelEdit"
          />
          <button class="crm-icon-btn" title="Сохранить" @click.stop="saveEdit(item)">
            <Icon name="mdi:check" size="14" />
          </button>
          <button class="crm-icon-btn" title="Отмена" @click.stop="cancelEdit">
            <Icon name="mdi:close" size="14" />
          </button>
        </template>

        <template v-else>
          <span class="tsub__text">{{ item.title }}</span>
          <button
            v-if="canEdit"
            class="crm-icon-btn"
            title="Редактировать"
            @click.stop="startEdit(item)"
          >
            <Icon name="mdi:pencil-outline" size="13" />
          </button>
          <button
            v-if="canDelete"
            class="crm-icon-btn crm-icon-btn--danger"
            title="Удалить"
            @click.stop="remove(item)"
          >
            <Icon name="mdi:trash-can-outline" size="13" />
          </button>
        </template>
      </li>
    </ul>

    <form v-if="canCreate" class="tsub__form" @submit.prevent="add">
      <input
        v-model="newTitle"
        class="crm-input"
        type="text"
        placeholder="Новая подзадача"
        maxlength="255"
      />
      <button
        type="submit"
        class="crm-btn crm-btn--solid crm-btn--sm"
        :disabled="!newTitle.trim() || adding"
      >
        <Icon v-if="adding" name="mdi:loading" class="spin" size="14" />
        Добавить
      </button>
    </form>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useBoardsStore } from 'stores/boards'
import { usePermissions } from '~/composables/usePermissions'
import { useNotifications } from '~/composables/useNotifications'
import type { BoardSubtaskDto, BoardTaskWithSubtasksDto } from 'shared/types/boards'

const props = defineProps<{ task: BoardTaskWithSubtasksDto }>()

const store = useBoardsStore()
const notifications = useNotifications()
const { can } = usePermissions()

const canCreate = computed(() => can('boards', 'create'))
const canEdit = computed(() => can('boards', 'edit'))
const canDelete = computed(() => can('boards', 'delete'))

const doneCount = computed(() => props.task.subtasks.filter(item => item.isCompleted).length)

const newTitle = ref('')
const adding = ref(false)

async function add(): Promise<void> {
  const title = newTitle.value.trim()
  if (!title || adding.value) return
  adding.value = true
  try {
    await store.createSubtask(props.task.id, { title })
    newTitle.value = ''
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось добавить подзадачу')
  } finally {
    adding.value = false
  }
}

async function toggle(item: BoardSubtaskDto): Promise<void> {
  try {
    await store.updateSubtask(item.id, { isCompleted: !item.isCompleted })
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось изменить подзадачу')
  }
}

/**
 * Клик по строке подзадачи — то же, что клик по чекбоксу.
 * Не срабатывает без права boards:edit и в режиме переименования строки.
 */
function onRowClick(item: BoardSubtaskDto): void {
  if (!canEdit.value || editingId.value === item.id) return
  void toggle(item)
}

// ── Переименование ─────────────────────────────────────────────────
const editingId = ref<number | null>(null)
const editingTitle = ref('')

function startEdit(item: BoardSubtaskDto): void {
  editingId.value = item.id
  editingTitle.value = item.title
}

function cancelEdit(): void {
  editingId.value = null
  editingTitle.value = ''
}

async function saveEdit(item: BoardSubtaskDto): Promise<void> {
  const title = editingTitle.value.trim()
  if (!title) return
  try {
    await store.updateSubtask(item.id, { title })
    cancelEdit()
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось сохранить подзадачу')
  }
}

async function remove(item: BoardSubtaskDto): Promise<void> {
  if (!window.confirm(`Удалить подзадачу «${item.title}»?`)) return
  try {
    await store.deleteSubtask(props.task.id, item.id)
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось удалить подзадачу')
  }
}
</script>

<style lang="scss" scoped>
.tsub {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 12px;
  border-top: 1px solid var(--crm-border);

  &__title {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    font-size: var(--crm-text-md);
    font-weight: 600;
    color: var(--crm-text-primary);
  }

  &__counter {
    font-size: var(--crm-text-xs);
    font-weight: 600;
    color: var(--crm-text-muted);
  }

  &__empty {
    margin: 0;
    font-size: var(--crm-text-sm);
    color: var(--crm-text-disabled);
  }

  &__list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  &__item {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 6px;
    border-radius: var(--crm-radius-md);
    transition: var(--crm-transition);

    &:hover {
      background: var(--crm-bg-elevated);
    }

    // Строка кликабельна: клик по ней отмечает подзадачу (как по чекбоксу)
    &--toggleable {
      cursor: pointer;

      &:hover .tsub__check {
        color: var(--crm-accent-hover);
      }
    }

    &--done .tsub__text {
      text-decoration: line-through;
      color: var(--crm-text-muted);
    }
  }

  &__check {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    background: transparent;
    border: none;
    color: var(--crm-accent);
    cursor: pointer;

    &:disabled {
      cursor: default;
      opacity: 0.6;
    }
  }

  &__text {
    flex: 1;
    min-width: 0;
    font-size: var(--crm-text-base);
    color: var(--crm-text-secondary);
    word-break: break-word;
  }

  &__input {
    flex: 1;
    min-width: 0;
    padding: 5px 8px;
  }

  &__form {
    display: flex;
    align-items: center;
    gap: 8px;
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
