<!-- app/components/pages/Cabinet/Objects/CreateObjectModal.vue -->
<template>
  <PagesCabinetUiModal
    :visible="modelValue"
    title="Новый объект организации"
    size="lg"
    closable
    @update:visible="$emit('update:modelValue', false)"
  >
    <div class="create-form">
      <div v-if="groupName" class="create-form__group">
        <Icon name="mdi:domain" size="14" />
        {{ groupName }}
      </div>

      <div class="field">
        <label class="field__label">Название <span class="field__req">*</span></label>
        <input v-model="form.name" type="text" class="field__input" placeholder="Объект на Ленина, 10" />
      </div>

      <div class="field">
        <label class="field__label">Адрес</label>
        <textarea v-model="form.address" class="field__input field__input--textarea" rows="2" placeholder="г. Рязань, ул. Ленина, 10" />
      </div>

      <div class="field-row">
        <div class="field">
          <label class="field__label">Статус</label>
          <select v-model="form.status" class="field__input">
            <option value="active">В работе</option>
            <option value="waiting">Ожидание</option>
            <option value="completed">Завершён</option>
            <option value="canceled">Отменён</option>
          </select>
        </div>
        <div class="field">
          <label class="field__label">Источник</label>
          <select v-model="form.source" class="field__input">
            <option value="">— Не указан —</option>
            <option value="Avito">Avito</option>
            <option value="Сарафанка">Сарафанка</option>
            <option value="Сайт">Сайт</option>
            <option value="Сайт + Директ">Сайт + Директ</option>
            <option value="Вновь обратившийся">Вновь обратившийся</option>
            <option value="Прочее">Прочее</option>
          </select>
        </div>
      </div>

      <div class="field-row">
        <div class="field">
          <label class="field__label">Дата начала</label>
          <input v-model="form.startDate" type="date" class="field__input" />
        </div>
        <div class="field">
          <label class="field__label">Плановая дата завершения</label>
          <input v-model="form.plannedEndDate" type="date" class="field__input" />
        </div>
      </div>

      <div class="field">
        <label class="field__label">Комментарий</label>
        <textarea v-model="form.comment" class="field__input field__input--textarea" rows="2" />
      </div>

      <div v-if="error" class="form-error">{{ error }}</div>
    </div>

    <template #footer>
      <button class="crm-btn crm-btn--ghost" type="button" @click="$emit('update:modelValue', false)">
        Отмена
      </button>
      <button class="crm-btn crm-btn--accent" type="button" :disabled="saving || !form.name.trim()" @click="save">
        <Icon v-if="saving" name="mdi:loading" class="spin" size="14" />
        {{ saving ? 'Создание...' : 'Создать объект' }}
      </button>
    </template>
  </PagesCabinetUiModal>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useApi } from '~/composables/useApi'

const props = defineProps<{
  modelValue: boolean
  groupId: number
  groupName?: string | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  created: [object: any]
}>()

const api = useApi()
const saving = ref(false)
const error = ref('')

const emptyForm = () => ({
  name: '',
  address: '',
  status: 'active',
  source: '',
  startDate: '',
  plannedEndDate: '',
  comment: ''
})

const form = ref(emptyForm())

watch(
  () => props.modelValue,
  visible => {
    if (!visible) return
    error.value = ''
    form.value = emptyForm()
  }
)

async function save() {
  if (!form.value.name.trim()) {
    error.value = 'Введите название объекта'
    return
  }

  saving.value = true
  error.value = ''

  try {
    const created = await api.post<any>('/api/objects', {
      ...form.value,
      name: form.value.name.trim(),
      groupId: props.groupId
    })
    emit('created', created)
    emit('update:modelValue', false)
  } catch (e: any) {
    error.value = e?.data?.message || e?.message || 'Не удалось создать объект'
  } finally {
    saving.value = false
  }
}
</script>

<style lang="scss" scoped>
.create-form {
  display: flex;
  flex-direction: column;
  gap: 14px;

  &__group {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    align-self: flex-start;
    padding: 4px 10px;
    border-radius: 20px;
    background: var(--crm-accent-dim);
    border: 1px solid var(--crm-accent-border);
    color: var(--crm-accent);
    font-size: var(--crm-text-xs);
    font-weight: 600;
  }
}

.field-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 5px;

  &__label {
    font-size: var(--crm-text-sm);
    font-weight: 500;
    color: var(--crm-text-secondary);
  }

  &__req {
    color: var(--crm-danger);
  }

  &__input {
    background: var(--crm-bg-elevated);
    border: 1px solid var(--crm-border-hover);
    border-radius: var(--crm-radius-md);
    color: var(--crm-text-primary);
    font-size: var(--crm-text-md);
    font-family: var(--crm-font-sans);
    padding: 8px 12px;
    outline: none;
    transition: var(--crm-transition);
    width: 100%;

    &:focus {
      border-color: var(--crm-accent);
      box-shadow: 0 0 0 3px var(--crm-accent-dim);
    }

    &--textarea {
      resize: vertical;
      min-height: 60px;
    }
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
