<!-- app/components/pages/Cabinet/Objects/GroupAttachModal.vue -->
<template>
  <PagesCabinetUiModal
    :visible="modelValue"
    :title="title"
    size="lg"
    closable
    @update:visible="$emit('update:modelValue', false)"
  >
    <div class="attach">
      <div class="attach__search">
        <Icon name="mdi:magnify" size="16" />
        <input v-model="search" type="text" placeholder="Поиск..." />
      </div>

      <div v-if="loading" class="attach__empty">Загрузка...</div>

      <div v-else-if="!filtered.length" class="attach__empty">
        {{ emptyText }}
      </div>

      <div v-else class="attach__list">
        <label
          v-for="item in filtered"
          :key="item.id"
          class="attach-item"
          :class="{ 'attach-item--active': isSelected(item.id) }"
        >
          <input
            v-if="mode === 'objects'"
            type="checkbox"
            :checked="isSelected(item.id)"
            @change="toggle(item.id)"
          />
          <input
            v-else
            type="radio"
            name="object-group"
            :checked="selectedGroupId === item.id"
            @change="selectedGroupId = item.id"
          />

          <span
            v-if="mode === 'objects'"
            class="attach-item__dot"
            :class="`attach-item__dot--${item.status}`"
          />

          <span class="attach-item__body">
            <span class="attach-item__name">{{ item.name }}</span>
            <span class="attach-item__meta">
              <template v-if="mode === 'objects'">
                {{ item.address || 'Адрес не указан' }}
                <template v-if="item.groupName"> · Организация: {{ item.groupName }}</template>
                <template v-else> · Без организации</template>
              </template>
              <template v-else>
                Объектов: {{ item.objectsCount }}
                <template v-if="item.contactPerson"> · {{ item.contactPerson }}</template>
              </template>
            </span>
          </span>
        </label>
      </div>

      <div v-if="error" class="form-error">{{ error }}</div>

      <div v-if="mode === 'objects' && selectedIds.length" class="attach__hint">
        Выбрано объектов: {{ selectedIds.length }}
      </div>
    </div>

    <template #footer>
      <button class="crm-btn crm-btn--ghost" type="button" @click="$emit('update:modelValue', false)">
        Отмена
      </button>
      <button class="crm-btn crm-btn--accent" type="button" :disabled="!canSubmit || saving" @click="submit">
        <Icon v-if="saving" name="mdi:loading" class="spin" size="14" />
        {{ saving ? 'Привязка...' : submitText }}
      </button>
    </template>
  </PagesCabinetUiModal>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useApi } from '~/composables/useApi'

const props = defineProps<{
  modelValue: boolean
  mode: 'organization' | 'objects'
  groupId?: number | null
  objectId?: number | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  attached: [result: any]
}>()

const api = useApi()
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const search = ref('')
const items = ref<any[]>([])
const selectedGroupId = ref<number | null>(null)
const selectedIds = ref<number[]>([])

const title = computed(() =>
  props.mode === 'objects' ? 'Привязать объекты к организации' : 'Привязать объект к организации'
)

const submitText = computed(() =>
  props.mode === 'objects' ? 'Привязать выбранные' : 'Привязать'
)

const emptyText = computed(() =>
  props.mode === 'objects'
    ? 'Нет объектов для привязки'
    : 'Организаций пока нет — создайте первую'
)

const filtered = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (!q) return items.value
  return items.value.filter(item =>
    String(item.name || '').toLowerCase().includes(q) ||
    String(item.address || '').toLowerCase().includes(q) ||
    String(item.groupName || '').toLowerCase().includes(q)
  )
})

const canSubmit = computed(() =>
  props.mode === 'objects' ? selectedIds.value.length > 0 : Boolean(selectedGroupId.value)
)

watch(
  () => props.modelValue,
  async visible => {
    if (!visible) return
    await load()
  }
)

async function load() {
  loading.value = true
  error.value = ''
  search.value = ''
  selectedGroupId.value = null
  selectedIds.value = []

  try {
    if (props.mode === 'objects') {
      const list = await api.get<any[]>('/api/objects')
      items.value = (list || []).filter(item => item.groupId !== props.groupId)
    } else {
      items.value = await api.get<any[]>('/api/object-groups') || []
    }
  } catch (e: any) {
    error.value = e?.data?.message || e?.message || 'Не удалось загрузить данные'
  } finally {
    loading.value = false
  }
}

function isSelected(id: number) {
  if (props.mode === 'organization') return selectedGroupId.value === id
  return selectedIds.value.includes(id)
}

function toggle(id: number) {
  if (props.mode === 'organization') {
    selectedGroupId.value = id
    return
  }
  selectedIds.value = selectedIds.value.includes(id)
    ? selectedIds.value.filter(value => value !== id)
    : [...selectedIds.value, id]
}
async function submit() {
  if (!canSubmit.value) return

  saving.value = true
  error.value = ''

  try {
    let result: any

    if (props.mode === 'organization') {
      result = await api.post<any>(`/api/object-groups/${selectedGroupId.value}/objects`, {
        objectIds: [props.objectId],
        move: true
      })
    } else {
      try {
        result = await api.post<any>(`/api/object-groups/${props.groupId}/objects`, {
          objectIds: selectedIds.value
        })
      } catch (e: any) {
        // Объекты уже в других организациях — подтверждаем перенос
        if (e?.statusCode === 409 || e?.status === 409) {
          if (!confirm(e?.data?.message || 'Объекты уже привязаны к другой организации. Перенести?')) {
            saving.value = false
            return
          }
          result = await api.post<any>(`/api/object-groups/${props.groupId}/objects`, {
            objectIds: selectedIds.value,
            move: true
          })
        } else {
          throw e
        }
      }
    }

    emit('attached', result)
    emit('update:modelValue', false)
  } catch (e: any) {
    error.value = e?.data?.message || e?.message || 'Не удалось привязать объекты'
  } finally {
    saving.value = false
  }
}
</script>

<style lang="scss" scoped>
.attach {
  display: flex;
  flex-direction: column;
  gap: 12px;

  &__search {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 7px 12px;
    background: var(--crm-bg-elevated);
    border: 1px solid var(--crm-border-hover);
    border-radius: var(--crm-radius-md);
    color: var(--crm-text-muted);

    input {
      flex: 1;
      background: transparent;
      border: none;
      outline: none;
      color: var(--crm-text-primary);
      font-size: var(--crm-text-sm);
      font-family: var(--crm-font-sans);
    }
  }

  &__empty {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 40px 20px;
    color: var(--crm-text-muted);
    font-size: var(--crm-text-sm);
  }

  &__list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    max-height: 420px;
    overflow-y: auto;
    padding-right: 2px;
  }

  &__hint {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
  }
}

.attach-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 12px;
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);
  background: var(--crm-bg-elevated);
  cursor: pointer;
  transition: var(--crm-transition);

  &:hover {
    border-color: var(--crm-border-hover);
  }

  &--active {
    border-color: var(--crm-accent-border);
    background: var(--crm-accent-dim);
  }

  input[type='checkbox'],
  input[type='radio'] {
    accent-color: var(--crm-accent);
    width: 15px;
    height: 15px;
    flex-shrink: 0;
  }

  &__dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex-shrink: 0;
    background: var(--crm-text-disabled);

    &--active { background: var(--crm-success); }
    &--waiting { background: var(--crm-warning); }
    &--completed { background: var(--crm-text-muted); }
    &--canceled { background: var(--crm-danger); }
  }

  &__body {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  &__name {
    font-size: var(--crm-text-sm);
    font-weight: 600;
    color: var(--crm-text-primary);
  }

  &__meta {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
  }
}

.form-error {
  padding: 8px 12px;
  border-radius: var(--crm-radius-md);
  background: var(--crm-danger-dim);
  border: 1px solid rgba(242, 95, 92, .35);
  color: var(--crm-danger);
  font-size: var(--crm-text-sm);
}

.crm-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 7px 12px;
  border-radius: var(--crm-radius-md);
  font-size: var(--crm-text-sm);
  font-weight: 500;
  cursor: pointer;
  transition: var(--crm-transition);

  &:disabled {
    opacity: .5;
    cursor: not-allowed;
  }

  &--ghost {
    background: transparent;
    border: 1px solid var(--crm-border-hover);
    color: var(--crm-text-secondary);

    &:hover {
      background: var(--crm-bg-elevated);
      color: var(--crm-text-primary);
    }
  }

  &--accent {
    background: var(--crm-accent-dim);
    border: 1px solid var(--crm-accent-border);
    color: var(--crm-accent);

    &:hover:not(:disabled) {
      background: rgba(0, 195, 245, .25);
    }
  }
}

.spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
</style>
