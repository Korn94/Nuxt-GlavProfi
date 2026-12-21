<!-- app/components/pages/Cabinet/settings/permissions/shared/SaveBar.vue -->
<template>
  <Transition name="savebar">
    <div v-if="visible && (changedCount > 0 || warnings.length > 0)" class="save-bar" role="region" aria-label="Сохранение изменений">
      <div class="save-bar__info">
        <div class="save-bar__summary">
          <Icon name="mdi:content-save-outline" size="18" />
          <span>
            Изменено разделов: <strong>{{ changedCount }}</strong>
            <template v-if="changedPagesLabel"> — {{ changedPagesLabel }}</template>
          </span>
        </div>

        <ul v-if="warnings.length > 0" class="save-bar__warnings">
          <li
            v-for="(warning, index) in warnings"
            :key="index"
            class="save-bar__warning"
            :class="`save-bar__warning--${warning.type}`"
          >
            <Icon :name="warningIcon(warning.type)" size="14" />
            <span>{{ warning.text }}</span>
          </li>
        </ul>
      </div>

      <div class="save-bar__actions">
        <button type="button" class="btn btn-secondary" :disabled="saving" @click="emit('cancel')">
          Отмена
        </button>
        <button
          type="button"
          class="btn btn-primary"
          :disabled="saving || blocked"
          :title="blocked ? 'Исправьте предупреждения перед сохранением' : 'Сохранить изменения'"
          @click="emit('save')"
        >
          <Icon v-if="saving" name="mdi:loading" size="16" class="spin" />
          <Icon v-else name="mdi:check" size="16" />
          {{ saving ? 'Сохранение...' : 'Сохранить' }}
        </button>
      </div>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { MatrixWarning } from '../composables/usePermissionMatrix'

const props = withDefaults(defineProps<{
  changedCount: number
  changedPagesLabel?: string
  warnings?: MatrixWarning[]
  saving?: boolean
  visible?: boolean
}>(), {
  changedPagesLabel: '',
  warnings: () => [],
  saving: false,
  visible: true
})

const emit = defineEmits<{
  save: []
  cancel: []
}>()

/** Блокируем сохранение, если сервер точно отклонит изменение (самоотзыв доступа) */
const blocked = computed(() => props.warnings.some(warning => warning.type === 'self'))

function warningIcon(type: MatrixWarning['type']): string {
  switch (type) {
    case 'critical': return 'mdi:alert-octagon-outline'
    case 'self': return 'mdi:account-cancel-outline'
    default: return 'mdi:information-outline'
  }
}
</script>

<style lang="scss" scoped>
.save-bar {
  position: sticky;
  bottom: 16px;
  z-index: 20;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
  padding: 0.875rem 1rem;
  background: var(--crm-bg-elevated);
  border: 1px solid var(--crm-accent-border);
  border-radius: var(--crm-radius-lg);
  box-shadow: var(--crm-shadow-lg);
}

.save-bar__info {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  min-width: 0;
  flex: 1 1 320px;
}

.save-bar__summary {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: var(--crm-text-md);
  color: var(--crm-text-primary);

  svg {
    color: var(--crm-accent);
    flex-shrink: 0;
  }

  strong {
    color: var(--crm-accent);
  }
}

.save-bar__warnings {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.save-bar__warning {
  display: flex;
  align-items: flex-start;
  gap: 0.375rem;
  font-size: var(--crm-text-sm);
  line-height: 1.4;

  svg {
    flex-shrink: 0;
    margin-top: 2px;
  }

  &--critical {
    color: var(--crm-danger);
  }

  &--self {
    color: var(--crm-danger);
  }

  &--info {
    color: var(--crm-text-secondary);
  }
}

.save-bar__actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-shrink: 0;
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

.savebar-enter-active,
.savebar-leave-active {
  transition: all 0.2s ease;
}

.savebar-enter-from,
.savebar-leave-to {
  opacity: 0;
  transform: translateY(10px);
}
</style>
