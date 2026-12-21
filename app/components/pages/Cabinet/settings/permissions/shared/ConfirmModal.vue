<!-- app/components/pages/Cabinet/settings/permissions/shared/ConfirmModal.vue -->
<template>
  <PagesCabinetUiModal
    :visible="visible"
    :title="title"
    size="sm"
    :closable="!loading"
    :close-on-click-outside="!loading"
    @update:visible="handleVisible"
  >
    <div class="confirm">
      <div class="confirm__icon" :class="`confirm__icon--${variant}`">
        <Icon :name="iconName" size="22" />
      </div>
      <p class="confirm__message">{{ message }}</p>
      <div v-if="$slots.default" class="confirm__content">
        <slot />
      </div>
    </div>

    <template #footer>
      <button type="button" class="btn btn-secondary" :disabled="loading" @click="close">
        {{ cancelLabel }}
      </button>
      <button
        type="button"
        class="btn"
        :class="variant === 'danger' ? 'btn-danger' : 'btn-primary'"
        :disabled="loading"
        @click="emit('confirm')"
      >
        <Icon v-if="loading" name="mdi:loading" size="16" class="spin" />
        {{ confirmLabel }}
      </button>
    </template>
  </PagesCabinetUiModal>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  visible: boolean
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  variant?: 'danger' | 'primary'
  loading?: boolean
  icon?: string
}>(), {
  confirmLabel: 'Подтвердить',
  cancelLabel: 'Отмена',
  variant: 'primary',
  loading: false,
  icon: ''
})

const emit = defineEmits<{
  'update:visible': [value: boolean]
  confirm: []
}>()

const iconName = computed(() => {
  if (props.icon) return props.icon
  return props.variant === 'danger' ? 'mdi:alert-outline' : 'mdi:help-circle-outline'
})

function close(): void {
  if (props.loading) return
  emit('update:visible', false)
}

function handleVisible(value: boolean): void {
  emit('update:visible', value)
}
</script>

<style lang="scss" scoped>
.confirm {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
}

.confirm__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;

  &--danger {
    background: var(--crm-danger-dim);
    color: var(--crm-danger);
  }

  &--primary {
    background: var(--crm-accent-dim);
    color: var(--crm-accent);
  }
}

.confirm__message {
  margin: 0;
  font-size: var(--crm-text-md);
  line-height: 1.5;
  color: var(--crm-text-secondary);
  white-space: pre-line;
}

.confirm__content {
  font-size: var(--crm-text-sm);
  color: var(--crm-text-secondary);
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

  &:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
}

.btn-secondary {
  background: var(--crm-bg-overlay);
  color: var(--crm-text-primary);
  border-color: var(--crm-border);

  &:hover:not(:disabled) {
    background: var(--crm-bg-elevated);
    border-color: var(--crm-border-hover);
  }
}

.btn-primary {
  background: var(--crm-accent);
  color: #0b0d12;

  &:hover:not(:disabled) {
    background: var(--crm-accent-hover);
  }
}

.btn-danger {
  background: var(--crm-danger);
  color: #0b0d12;

  &:hover:not(:disabled) {
    filter: brightness(1.08);
  }
}

.spin {
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}
</style>
