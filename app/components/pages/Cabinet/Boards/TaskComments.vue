<!-- app/components/pages/Cabinet/Boards/TaskComments.vue -->
<!--
  💬 Комментарии задачи: список (автор, дата), добавление, редактирование и
  удаление своих (админ может удалять чужие — проверяет сервер).
  Комментарии грузятся лениво при открытии модалки задачи.
-->
<template>
  <section class="tcom">
    <header class="tcom__head">
      <h4 class="tcom__title">
        Комментарии
        <span v-if="list.length" class="tcom__counter">{{ list.length }}</span>
      </h4>
    </header>

    <div v-if="loading" class="tcom__state">
      <Icon name="mdi:loading" class="spin" size="14" />
      <span>Загрузка...</span>
    </div>
    <p v-else-if="list.length === 0" class="tcom__empty">Комментариев пока нет</p>

    <ul v-else class="tcom__list">
      <li v-for="item in list" :key="item.id" class="tcom__item">
        <div class="tcom__meta">
          <span class="tcom__author">{{ authorName(item) }}</span>
          <span class="tcom__date">{{ formatDate(item.createdAt) }}</span>
          <button
            v-if="canEdit && isOwn(item)"
            class="crm-icon-btn"
            title="Редактировать"
            @click="startEdit(item)"
          >
            <Icon name="mdi:pencil-outline" size="13" />
          </button>
          <button
            v-if="canDelete && (isOwn(item) || isAdmin)"
            class="crm-icon-btn crm-icon-btn--danger"
            title="Удалить"
            @click="remove(item)"
          >
            <Icon name="mdi:trash-can-outline" size="13" />
          </button>
        </div>

        <template v-if="editingId === item.id">
          <textarea v-model="editingText" class="crm-input" rows="2" maxlength="2000" />
          <div class="tcom__edit-actions">
            <button class="crm-btn crm-btn--ghost crm-btn--sm" @click="cancelEdit">Отмена</button>
            <button
              class="crm-btn crm-btn--solid crm-btn--sm"
              :disabled="!editingText.trim()"
              @click="saveEdit(item)"
            >
              Сохранить
            </button>
          </div>
        </template>
        <p v-else class="tcom__text">{{ item.comment }}</p>
      </li>
    </ul>

    <form v-if="canCreate" class="tcom__form" @submit.prevent="add">
      <textarea
        v-model="newText"
        class="crm-input"
        rows="2"
        placeholder="Написать комментарий..."
        maxlength="2000"
      />
      <button
        type="submit"
        class="crm-btn crm-btn--solid crm-btn--sm"
        :disabled="!newText.trim() || adding"
      >
        <Icon v-if="adding" name="mdi:loading" class="spin" size="14" />
        Добавить
      </button>
    </form>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useBoardsStore } from 'stores/boards'
import { useAuthStore } from 'stores/auth'
import { usePermissions } from '~/composables/usePermissions'
import { useNotifications } from '~/composables/useNotifications'
import type { BoardCommentDto } from 'shared/types/boards'

const props = defineProps<{ taskId: number }>()

const store = useBoardsStore()
const authStore = useAuthStore()
const notifications = useNotifications()
const { can, hasRole } = usePermissions()

const canCreate = computed(() => can('boards', 'create'))
const canEdit = computed(() => can('boards', 'edit'))
const canDelete = computed(() => can('boards', 'delete'))
const isAdmin = computed(() => hasRole('admin'))

const list = computed(() => store.commentsOfTask(props.taskId))
const loading = ref(false)

async function load(): Promise<void> {
  loading.value = true
  try {
    await store.fetchComments(props.taskId)
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось загрузить комментарии')
  } finally {
    loading.value = false
  }
}

watch(() => props.taskId, load, { immediate: true })

function isOwn(item: BoardCommentDto): boolean {
  return Number(item.userId) === Number(authStore.user?.id)
}

function authorName(item: BoardCommentDto): string {
  return item.user?.name || item.user?.login || `Пользователь #${item.userId}`
}

/** ISO / 'YYYY-MM-DD HH:MM:SS' → 'DD.MM.YYYY HH:MM' */
function formatDate(value: string | null): string {
  if (!value) return ''
  const datePart = value.slice(0, 10)
  const timePart = value.slice(11, 16)
  const [year, month, day] = datePart.split('-')
  if (!year || !month || !day) return datePart
  return `${day}.${month}.${year}${timePart ? ` ${timePart}` : ''}`
}

// ── Добавление ─────────────────────────────────────────────────────
const newText = ref('')
const adding = ref(false)

async function add(): Promise<void> {
  const comment = newText.value.trim()
  if (!comment || adding.value) return
  adding.value = true
  try {
    await store.createComment(props.taskId, { comment })
    newText.value = ''
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось добавить комментарий')
  } finally {
    adding.value = false
  }
}

// ── Редактирование ─────────────────────────────────────────────────
const editingId = ref<number | null>(null)
const editingText = ref('')

function startEdit(item: BoardCommentDto): void {
  editingId.value = item.id
  editingText.value = item.comment
}

function cancelEdit(): void {
  editingId.value = null
  editingText.value = ''
}

async function saveEdit(item: BoardCommentDto): Promise<void> {
  const comment = editingText.value.trim()
  if (!comment) return
  try {
    await store.updateComment(props.taskId, item.id, { comment })
    cancelEdit()
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось сохранить комментарий')
  }
}

async function remove(item: BoardCommentDto): Promise<void> {
  if (!window.confirm('Удалить комментарий?')) return
  try {
    await store.deleteComment(props.taskId, item.id)
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось удалить комментарий')
  }
}
</script>

<style lang="scss" scoped>
.tcom {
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

  &__state,
  &__empty {
    display: flex;
    align-items: center;
    gap: 6px;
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
    gap: 10px;
  }

  &__item {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px 10px;
    background: var(--crm-bg-elevated);
    border: 1px solid var(--crm-border);
    border-radius: var(--crm-radius-md);
  }

  &__meta {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  &__author {
    font-size: var(--crm-text-sm);
    font-weight: 600;
    color: var(--crm-text-primary);
  }

  &__date {
    flex: 1;
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
  }

  &__text {
    margin: 0;
    font-size: var(--crm-text-base);
    color: var(--crm-text-secondary);
    white-space: pre-wrap;
    word-break: break-word;
  }

  &__edit-actions {
    display: flex;
    justify-content: flex-end;
    gap: 6px;
  }

  &__form {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 6px;

    .crm-input {
      width: 100%;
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
