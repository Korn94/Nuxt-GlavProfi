<!-- app/components/pages/Cabinet/settings/permissions/shared/MatrixCell.vue -->
<template>
  <div class="matrix-cell">
    <!-- Действие не поддерживается разделом -->
    <span v-if="!supported" class="matrix-cell__unsupported" title="Раздел не поддерживает это действие">—</span>

    <!-- Режим роли: обычный переключатель -->
    <button
      v-else-if="mode === 'role'"
      type="button"
      class="matrix-toggle"
      :class="{ 'matrix-toggle--on': value }"
      :disabled="disabled"
      :title="title"
      :aria-pressed="value"
      @click="handleClick"
    >
      <Icon :name="value ? 'mdi:check-bold' : 'mdi:minus'" size="14" />
    </button>

    <!-- Режим пользователя: три состояния (наследовать / разрешить / запретить) -->
    <button
      v-else
      type="button"
      class="matrix-tristate"
      :class="triStateClasses"
      :disabled="disabled"
      :title="title"
      @click="handleClick"
    >
      <Icon :name="triStateIcon" size="14" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ACTION_LABELS, type PageAction } from 'shared/constants/permissions'

const props = withDefaults(defineProps<{
  mode: 'role' | 'user'
  action: PageAction
  supported?: boolean
  /** Режим роли: значение права */
  value?: boolean
  /** Режим пользователя: override (null = наследовать от роли) */
  overrideValue?: boolean | null
  /** Режим пользователя: значение права роли */
  inherited?: boolean
  /** Режим пользователя: итоговое эффективное значение */
  effective?: boolean
  disabled?: boolean
  /** Расшифровка спец. операций раздела (подсказка для ячейки special) */
  specialHint?: string | null
}>(), {
  supported: true,
  value: false,
  overrideValue: null,
  inherited: false,
  effective: false,
  disabled: false,
  specialHint: null
})

const emit = defineEmits<{
  change: [value: boolean | null]
}>()

const title = computed(() => {
  const actionLabel = ACTION_LABELS[props.action]
  const detail = props.action === 'special' && props.specialHint
    ? ` — ${props.specialHint}`
    : ''

  if (!props.supported) {
    return `Раздел не поддерживает действие «${actionLabel}»`
  }

  if (props.mode === 'role') {
    return props.value
      ? `«${actionLabel}»: включено. Клик — выключить${detail}`
      : `«${actionLabel}»: выключено. Клик — включить${detail}`
  }

  if (props.overrideValue === true) {
    return `«${actionLabel}»: разрешено индивидуально. Клик — запретить${detail}`
  }
  if (props.overrideValue === false) {
    return `«${actionLabel}»: запрещено индивидуально. Клик — как у роли${detail}`
  }
  return `«${actionLabel}»: как у роли (${props.inherited ? 'включено' : 'выключено'}). Клик — разрешить${detail}`
})

const triStateIcon = computed(() => {
  if (props.overrideValue === true) return 'mdi:check-bold'
  if (props.overrideValue === false) return 'mdi:close-thick'
  return props.inherited ? 'mdi:check' : 'mdi:minus'
})

const triStateClasses = computed(() => ({
  'matrix-tristate--allow': props.overrideValue === true,
  'matrix-tristate--deny': props.overrideValue === false,
  'matrix-tristate--inherit': props.overrideValue === null || props.overrideValue === undefined,
  'matrix-tristate--inherited-on':
    (props.overrideValue === null || props.overrideValue === undefined) && props.inherited
}))

function handleClick(): void {
  if (props.disabled) return

  if (props.mode === 'role') {
    emit('change', !props.value)
    return
  }

  // Цикл: наследовать → разрешить → запретить → наследовать
  if (props.overrideValue === null || props.overrideValue === undefined) {
    emit('change', true)
  } else if (props.overrideValue === true) {
    emit('change', false)
  } else {
    emit('change', null)
  }
}
</script>

<style lang="scss" scoped>
.matrix-cell {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
}

.matrix-cell__unsupported {
  color: var(--crm-text-disabled);
  font-size: var(--crm-text-sm);
  user-select: none;
}

.matrix-toggle,
.matrix-tristate {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  background: transparent;
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-sm);
  color: var(--crm-text-disabled);
  cursor: pointer;
  transition: all var(--crm-transition);

  &:hover:not(:disabled) {
    border-color: var(--crm-border-hover);
    background: var(--crm-bg-overlay);
    color: var(--crm-text-secondary);
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }

  &:focus-visible {
    outline: none;
    border-color: var(--crm-border-focus);
    box-shadow: 0 0 0 2px var(--crm-accent-dim);
  }
}

.matrix-toggle--on {
  background: var(--crm-accent-dim);
  border-color: var(--crm-accent-border);
  color: var(--crm-accent);

  &:hover:not(:disabled) {
    background: var(--crm-accent-dim);
    border-color: var(--crm-accent);
    color: var(--crm-accent);
  }
}

.matrix-tristate--inherit {
  border-style: dashed;
  background: transparent;
  color: var(--crm-text-disabled);
}

.matrix-tristate--inherited-on {
  color: var(--crm-text-muted);
  border-color: var(--crm-border-hover);
}

.matrix-tristate--allow {
  background: var(--crm-success-dim);
  border-color: rgba(61, 214, 140, 0.45);
  color: var(--crm-success);

  &:hover:not(:disabled) {
    background: var(--crm-success-dim);
    border-color: var(--crm-success);
    color: var(--crm-success);
  }
}

.matrix-tristate--deny {
  background: var(--crm-danger-dim);
  border-color: rgba(242, 95, 92, 0.45);
  color: var(--crm-danger);

  &:hover:not(:disabled) {
    background: var(--crm-danger-dim);
    border-color: var(--crm-danger);
    color: var(--crm-danger);
  }
}
</style>
