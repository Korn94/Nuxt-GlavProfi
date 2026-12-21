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
      <button type="button" class="crm-btn crm-btn--ghost" :disabled="loading" @click="close">
        {{ cancelLabel }}
      </button>
      <button
        type="button"
        class="crm-btn"
        :class="variant === 'danger' ? 'crm-btn--danger' : 'crm-btn--solid'"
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

.spin {
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}
</style>
