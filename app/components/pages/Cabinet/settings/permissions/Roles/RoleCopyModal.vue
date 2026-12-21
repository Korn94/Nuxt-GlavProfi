<!-- app/components/pages/Cabinet/settings/permissions/Roles/RoleCopyModal.vue -->
<template>
  <PagesCabinetUiModal
    :visible="visible"
    title="Скопировать права из роли"
    size="md"
    :closable="!loading"
    :close-on-click-outside="!loading"
    @update:visible="handleVisible"
  >
    <div class="copy-modal">
      <p class="copy-modal__hint">
        Права роли <strong>«{{ targetRole?.label || '—' }}»</strong> будут полностью заменены правами выбранной роли.
        Пользователи изменяемой роли будут отключены от системы.
      </p>

      <div v-if="sourceRoles.length > 0" class="copy-modal__list">
        <button
          v-for="role in sourceRoles"
          :key="role.role"
          type="button"
          class="copy-option"
          :class="{ 'copy-option--active': from === role.role }"
          :disabled="loading"
          @click="from = role.role"
        >
          <span class="copy-option__radio"></span>
          <span class="copy-option__label">{{ role.label }}</span>
          <span class="copy-option__count">{{ role.userCount }} чел.</span>
        </button>
      </div>
      <p v-else class="copy-modal__empty">Нет других ролей для копирования</p>
    </div>

    <template #footer>
      <button type="button" class="btn btn-secondary" :disabled="loading" @click="handleVisible(false)">
        Отмена
      </button>
      <button type="button" class="btn btn-primary" :disabled="loading || !from" @click="handleCopy">
        <Icon v-if="loading" name="mdi:loading" size="16" class="spin" />
        Скопировать
      </button>
    </template>
  </PagesCabinetUiModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'

interface CopyRoleOption {
  role: string
  label: string
  userCount: number
}

const props = withDefaults(defineProps<{
  visible: boolean
  targetRole: { role: string; label: string } | null
  roles: CopyRoleOption[]
  loading?: boolean
}>(), {
  loading: false
})

const emit = defineEmits<{
  'update:visible': [value: boolean]
  copy: [from: string]
}>()

const from = ref<string | null>(null)

const sourceRoles = computed<CopyRoleOption[]>(() =>
  props.roles.filter(role => role.role !== props.targetRole?.role)
)

watch(
  () => [props.visible, props.targetRole?.role] as const,
  ([visible]) => {
    if (visible) {
      from.value = sourceRoles.value[0]?.role ?? null
    }
  }
)

function handleVisible(value: boolean): void {
  if (props.loading) return
  emit('update:visible', value)
}

function handleCopy(): void {
  if (!from.value || props.loading) return
  emit('copy', from.value)
}
</script>

<style lang="scss" scoped>
.copy-modal {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
}

.copy-modal__hint {
  margin: 0;
  font-size: var(--crm-text-sm);
  line-height: 1.5;
  color: var(--crm-text-secondary);

  strong {
    color: var(--crm-text-primary);
  }
}

.copy-modal__list {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
  max-height: 320px;
  overflow-y: auto;
}

.copy-option {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  padding: 0.625rem 0.75rem;
  background: var(--crm-bg-elevated);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);
  color: var(--crm-text-primary);
  font-size: var(--crm-text-md);
  font-family: var(--crm-font-sans);
  cursor: pointer;
  transition: all var(--crm-transition);

  &:hover:not(:disabled) {
    border-color: var(--crm-border-hover);
    background: var(--crm-bg-overlay);
  }

  &--active {
    border-color: var(--crm-accent-border);
    background: var(--crm-accent-dim);
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
}

.copy-option__radio {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 1px solid var(--crm-border-hover);
  flex-shrink: 0;
  position: relative;

  .copy-option--active & {
    border-color: var(--crm-accent);

    &::after {
      content: '';
      position: absolute;
      inset: 3px;
      border-radius: 50%;
      background: var(--crm-accent);
    }
  }
}

.copy-option__label {
  flex: 1;
  text-align: left;
  font-weight: 500;
}

.copy-option__count {
  font-size: var(--crm-text-xs);
  color: var(--crm-text-muted);
}

.copy-modal__empty {
  margin: 0;
  font-size: var(--crm-text-sm);
  color: var(--crm-text-muted);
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

.spin {
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}
</style>
