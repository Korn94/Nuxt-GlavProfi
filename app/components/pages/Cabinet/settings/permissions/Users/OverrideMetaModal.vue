<!-- app/components/pages/Cabinet/settings/permissions/Users/OverrideMetaModal.vue -->
<template>
  <PagesCabinetUiModal
    :visible="visible"
    :title="`Условия доступа: ${pageLabel}`"
    size="md"
    @update:visible="handleVisible"
  >
    <div class="meta-modal">
      <label class="meta-field">
        <span class="meta-field__label">Причина</span>
        <textarea
          v-model="reason"
          class="meta-field__input meta-field__textarea"
          maxlength="500"
          rows="3"
          placeholder="Например: временная подмена сотрудника"
        ></textarea>
        <span class="meta-field__hint">{{ reason.length }}/500</span>
      </label>

      <label class="meta-field">
        <span class="meta-field__label">Действует до (МСК)</span>
        <input v-model="expiresAt" type="datetime-local" class="meta-field__input">
        <span class="meta-field__hint">Пусто — бессрочно. Время указывается по Москве.</span>
      </label>

      <div class="meta-modal__note">
        <Icon name="mdi:information-outline" size="14" />
        <span>Причина и срок действуют только для раздела «{{ pageLabel }}» и сохраняются вместе с правами.</span>
      </div>
    </div>

    <template #footer>
      <button type="button" class="btn btn-secondary" @click="handleVisible(false)">Отмена</button>
      <button type="button" class="btn btn-primary" @click="handleSave">Применить</button>
    </template>
  </PagesCabinetUiModal>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import type { OverrideMeta } from '~/composables/usePermissionsApi'
import { toDateTimeLocalValue } from 'shared/utils/permissions'

const props = withDefaults(defineProps<{
  visible: boolean
  pageLabel: string
  meta?: OverrideMeta
}>(), {
  meta: () => ({ reason: null, expiresAt: null })
})

const emit = defineEmits<{
  'update:visible': [value: boolean]
  save: [meta: OverrideMeta]
}>()

const reason = ref('')
const expiresAt = ref('')

watch(
  () => props.visible,
  (visible) => {
    if (!visible) return
    reason.value = props.meta?.reason ?? ''
    expiresAt.value = toDateTimeLocalValue(props.meta?.expiresAt ?? null)
  }
)

function handleVisible(value: boolean): void {
  emit('update:visible', value)
}

function handleSave(): void {
  const trimmed = reason.value.trim()
  emit('save', {
    reason: trimmed ? trimmed : null,
    expiresAt: expiresAt.value ? expiresAt.value : null
  })
  emit('update:visible', false)
}
</script>

<style lang="scss" scoped>
.meta-modal {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.meta-field {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.meta-field__label {
  font-size: var(--crm-text-sm);
  font-weight: 500;
  color: var(--crm-text-primary);
}

.meta-field__input {
  width: 100%;
  padding: 0.5rem 0.625rem;
  background: var(--crm-bg-elevated);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);
  color: var(--crm-text-primary);
  font-size: var(--crm-text-sm);
  font-family: var(--crm-font-sans);
  outline: none;
  transition: border-color var(--crm-transition);

  &:focus {
    border-color: var(--crm-border-focus);
  }
}

.meta-field__textarea {
  resize: vertical;
  min-height: 76px;
}

.meta-field__hint {
  font-size: var(--crm-text-xs);
  color: var(--crm-text-muted);
}

.meta-modal__note {
  display: flex;
  align-items: flex-start;
  gap: 0.375rem;
  padding: 0.625rem 0.75rem;
  background: var(--crm-info-dim);
  border-radius: var(--crm-radius-md);
  font-size: var(--crm-text-xs);
  line-height: 1.45;
  color: var(--crm-text-secondary);

  svg {
    flex-shrink: 0;
    margin-top: 1px;
    color: var(--crm-info);
  }
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.375rem;
  padding: 0.5rem 1rem;
  font-size: var(--crm-text-sm);
  font-weight: 500;
  font-family: var(--crm-font-sans);
  border-radius: var(--crm-radius-md);
  border: 1px solid transparent;
  cursor: pointer;
  transition: all var(--crm-transition);
  white-space: nowrap;
}

.btn-secondary {
  background: var(--crm-bg-overlay);
  color: var(--crm-text-primary);
  border-color: var(--crm-border);

  &:hover {
    background: var(--crm-bg-elevated);
    border-color: var(--crm-border-hover);
  }
}

.btn-primary {
  background: var(--crm-accent);
  color: #0b0d12;

  &:hover {
    background: var(--crm-accent-hover);
  }
}
</style>
