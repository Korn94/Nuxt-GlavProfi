<!-- app/components/pages/Cabinet/Analytics/Summary.vue -->
<!-- Плашки сверху: квота Яндекса, ожидающие выгрузки, автосбор (кнопка вкл/выкл). -->
<template>
  <div class="summary">
    <div class="card">
      <div class="card__label">Лимит Яндекса на сегодня</div>
      <div class="card__value">
        {{ data.quota.remaining }} <span class="card__muted">из {{ data.quota.limit }}</span>
      </div>
      <div class="bar"><div class="bar__fill" :class="quotaClass" :style="{ width: quotaPercent + '%' }" /></div>
      <div class="card__hint">1 страница × 1 день = 1 запрос. Обновится в 00:00 МСК</div>
    </div>

    <div class="card">
      <div class="card__label">Выгрузки в ожидании</div>
      <div class="card__value">{{ data.activeTasks }} <span class="card__muted">стр.</span></div>
      <div class="card__hint">
        Яндекс формирует отчёт от 20 минут до 24 часов; сервер забирает готовые сам (каждые 10 минут)
      </div>
    </div>

    <div class="card">
      <div class="card__label">Данные в Яндексе</div>
      <div class="card__value">
        {{ data.latestAvailableDate ? formatDate(data.latestAvailableDate) : '—' }}
      </div>
      <div class="card__hint">
        Последний доступный день. За окно {{ data.windowDays }} дн. доступно: {{ data.availableDays }}
      </div>
    </div>

    <div class="card card--auto">
      <div class="card__label">Автосбор</div>
      <div class="auto">
        <button
          class="crm-btn crm-btn--sm"
          :class="data.auto.enabled ? 'crm-btn--ghost' : 'crm-btn--solid'"
          :disabled="togglingAuto || !data.configured"
          @click="$emit('toggle-auto', !data.auto.enabled)"
        >
          <Icon :name="data.auto.enabled ? 'mdi:pause' : 'mdi:play'" size="14" />
          {{ data.auto.enabled ? 'Выключить' : 'Включить' }}
        </button>
        <span class="auto__state" :class="{ 'auto__state--on': data.auto.enabled }">
          {{ data.auto.enabled ? 'Включён' : 'Выключен' }}
        </span>
      </div>
      <div class="card__hint">
        {{ data.auto.message || 'Сам запрашивает недостающие дни в пределах лимита. Когда всё собрано — запросы не тратятся.' }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { AnalyticsPagesResponse } from 'shared/types/analytics'

const props = defineProps<{
  data: AnalyticsPagesResponse
  togglingAuto: boolean
}>()

defineEmits<{ 'toggle-auto': [enabled: boolean] }>()

const quotaPercent = computed(() =>
  props.data.quota.limit ? Math.round((props.data.quota.remaining / props.data.quota.limit) * 100) : 0
)
const quotaClass = computed(() =>
  quotaPercent.value <= 10 ? 'bar__fill--err' : quotaPercent.value <= 40 ? 'bar__fill--warn' : ''
)

function formatDate(date: string): string {
  const [y, m, d] = date.split('-')
  return `${d}.${m}.${y}`
}
</script>

<style lang="scss" scoped>
.summary {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;

  @media (max-width: 1100px) {
    grid-template-columns: repeat(2, 1fr);
  }

  @media (max-width: 600px) {
    grid-template-columns: 1fr;
  }
}

.card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 14px;
  background: var(--crm-bg-surface);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);

  &__label {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    font-weight: 600;
  }

  &__value {
    font-size: var(--crm-text-xl);
    font-weight: 600;
    color: var(--crm-text-primary);
  }

  &__muted {
    font-size: var(--crm-text-base);
    font-weight: 400;
    color: var(--crm-text-muted);
  }

  &__hint {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
    line-height: 1.45;
  }
}

.bar {
  height: 4px;
  border-radius: 2px;
  background: var(--crm-bg-overlay);
  overflow: hidden;

  &__fill {
    height: 100%;
    background: var(--crm-success);
    transition: width 0.3s;

    &--warn {
      background: var(--crm-warning);
    }

    &--err {
      background: var(--crm-danger);
    }
  }
}

.auto {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 32px;

  &__state {
    font-size: var(--crm-text-sm);
    color: var(--crm-text-muted);
    font-weight: 600;

    &--on {
      color: var(--crm-success);
    }
  }
}
</style>
