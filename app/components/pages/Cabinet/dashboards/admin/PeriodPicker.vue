<!-- app/components/pages/Cabinet/dashboards/admin/PeriodPicker.vue -->
<!-- Общий выбор периода для всех финансовых виджетов: пресеты + произвольные даты -->
<template>
  <div class="period">
    <div class="period__presets">
      <button
        v-for="p in presets"
        :key="p.key"
        type="button"
        class="period__chip"
        :class="{ 'period__chip--active': activePreset === p.key }"
        @click="selectPreset(p.key)"
      >
        {{ p.label }}
      </button>
      <button
        type="button"
        class="period__chip"
        :class="{ 'period__chip--active': activePreset === 'custom' || showCustom }"
        @click="showCustom = !showCustom"
      >
        <Icon name="mdi:calendar-range" size="13" />
        Период
      </button>
    </div>

    <div v-if="showCustom" class="period__custom">
      <input v-model="from" type="date" class="period__input" :max="to || undefined">
      <span class="period__sep">—</span>
      <input v-model="to" type="date" class="period__input" :min="from || undefined">
      <button type="button" class="crm-btn crm-btn--solid crm-btn--sm" :disabled="!canApply" @click="applyCustom">
        Применить
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { getPresetRange, type PeriodPreset } from '~/composables/useAdminDashboard'

const props = defineProps<{ startDate: string; endDate: string }>()
const emit = defineEmits<{ change: [range: { startDate: string; endDate: string }] }>()

const presets: Array<{ key: PeriodPreset; label: string }> = [
  { key: 'month', label: 'Этот месяц' },
  { key: 'prevMonth', label: 'Прошлый месяц' },
  { key: 'quarter', label: 'Квартал' },
  { key: 'year', label: 'Год' }
]

const showCustom = ref(false)
const from = ref(props.startDate)
const to = ref(props.endDate)

watch(() => [props.startDate, props.endDate], ([s, e]) => {
  from.value = s as string
  to.value = e as string
})

/** Какой пресет совпадает с текущим периодом (или 'custom') */
const activePreset = computed<PeriodPreset | 'custom'>(() => {
  for (const p of presets) {
    const r = getPresetRange(p.key)
    if (r.startDate === props.startDate && r.endDate === props.endDate) return p.key
  }
  return 'custom'
})

const canApply = computed(() => Boolean(from.value && to.value && from.value <= to.value))

function selectPreset(key: PeriodPreset) {
  showCustom.value = false
  emit('change', getPresetRange(key))
}

function applyCustom() {
  if (!canApply.value) return
  showCustom.value = false
  emit('change', { startDate: from.value, endDate: to.value })
}
</script>

<style lang="scss" scoped>
.period {
  display: flex;
  flex-direction: column;
  gap: 8px;

  &__presets {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  &__chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 5px 11px;
    background: var(--crm-bg-surface);
    border: 1px solid var(--crm-border);
    border-radius: 999px;
    color: var(--crm-text-secondary);
    font-size: var(--crm-text-sm);
    font-family: inherit;
    cursor: pointer;
    transition: var(--crm-transition);

    &:hover {
      border-color: var(--crm-border-hover);
      color: var(--crm-text-primary);
    }

    &--active {
      background: var(--crm-accent-dim);
      border-color: var(--crm-accent-border);
      color: var(--crm-accent);
    }
  }

  &__custom {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }

  &__input {
    background: var(--crm-bg-elevated);
    border: 1px solid var(--crm-border-hover);
    border-radius: var(--crm-radius-md);
    color: var(--crm-text-primary);
    font-size: var(--crm-text-sm);
    font-family: inherit;
    padding: 5px 8px;
    outline: none;
    transition: var(--crm-transition);

    &:focus {
      border-color: var(--crm-accent);
      box-shadow: 0 0 0 3px var(--crm-accent-dim);
    }
  }

  &__sep {
    color: var(--crm-text-muted);
    font-size: var(--crm-text-sm);
  }
}
</style>
