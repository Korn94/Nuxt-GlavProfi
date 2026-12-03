<!-- app/components/pages/Cabinet/Objects/GroupEditModal.vue -->
<template>
  <PagesCabinetUiModal
    :visible="modelValue"
    :title="group ? 'Редактировать организацию' : 'Новая организация'"
    size="md"
    closable
    @update:visible="$emit('update:modelValue', false)"
  >
    <div class="group-form">
      <div class="field">
        <label class="field__label">Название <span class="field__req">*</span></label>
        <input v-model="form.name" type="text" class="field__input" placeholder="ООО «Ромашка»" />
      </div>

      <div class="field-row">
        <div class="field">
          <label class="field__label">Контактное лицо</label>
          <input v-model="form.contactPerson" type="text" class="field__input" placeholder="Иван Иванов" />
        </div>
        <div class="field">
          <label class="field__label">Телефон</label>
          <input v-model="form.phone" type="text" class="field__input" placeholder="+7 ..." />
        </div>
      </div>

      <div class="field-row">
        <div class="field">
          <label class="field__label">E-mail</label>
          <input v-model="form.email" type="email" class="field__input" placeholder="mail@example.ru" />
        </div>
        <div class="field">
          <label class="field__label">ИНН</label>
          <input v-model="form.inn" type="text" class="field__input" placeholder="ИНН" />
        </div>
      </div>

      <div class="field">
        <label class="field__label">Комментарий</label>
        <textarea v-model="form.comment" class="field__input field__input--textarea" rows="3" />
      </div>

      <div v-if="error" class="form-error">{{ error }}</div>

      <div v-if="!group && attachObjectId" class="form-hint">
        Текущий объект будет автоматически привязан к новой организации.
      </div>
    </div>

    <template #footer>
      <button class="crm-btn crm-btn--ghost" type="button" @click="$emit('update:modelValue', false)">
        Отмена
      </button>
      <button class="crm-btn crm-btn--accent" type="button" :disabled="saving || !form.name.trim()" @click="save">
        <Icon v-if="saving" name="mdi:loading" class="spin" size="14" />
        {{ saving ? 'Сохранение...' : (group ? 'Сохранить' : 'Создать') }}
      </button>
    </template>
  </PagesCabinetUiModal>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useApi } from '~/composables/useApi'

const props = defineProps<{
  modelValue: boolean
  group: any | null
  attachObjectId?: number | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  saved: [group: any]
}>()

const api = useApi()
const saving = ref(false)
const error = ref('')

const emptyForm = () => ({
  name: '',
  contactPerson: '',
  phone: '',
  email: '',
  inn: '',
  comment: ''
})

const form = ref(emptyForm())

watch(
  () => props.modelValue,
  visible => {
    if (!visible) return
    error.value = ''
    form.value = props.group
      ? {
          name: props.group.name || '',
          contactPerson: props.group.contactPerson || '',
          phone: props.group.phone || '',
          email: props.group.email || '',
          inn: props.group.inn || '',
          comment: props.group.comment || ''
        }
      : emptyForm()
  }
)

async function save() {
  if (!form.value.name.trim()) {
    error.value = 'Введите название организации'
    return
  }

  saving.value = true
  error.value = ''

  try {
    const payload = { ...form.value, name: form.value.name.trim() }
    const result = props.group
      ? await api.put<any>(`/api/object-groups/${props.group.id}`, payload)
      : await api.post<any>('/api/object-groups', {
          ...payload,
          attachObjectId: props.attachObjectId || null
        })

    emit('saved', result)
    emit('update:modelValue', false)
  } catch (e: any) {
    error.value = e?.data?.message || e?.message || 'Не удалось сохранить организацию'
  } finally {
    saving.value = false
  }
}
</script>

<style lang="scss" scoped>
.group-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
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
      min-height: 64px;
    }

    &::placeholder {
      color: var(--crm-text-disabled);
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

.form-hint {
  font-size: var(--crm-text-xs);
  color: var(--crm-text-muted);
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
