<!-- app/components/pages/Cabinet/dashboards/admin/ProfitabilityCard.vue -->
<!-- Широкий блок: прибыльность завершённых объектов (график, убыточные, топ по прибыли в месяц)
     и оплаты по объектам (ждут доплату; объекты в работе — сколько приходов ещё предстоит).
     Прибыль = приход + материалы клиента − материалы − работы.
     У объектов, ждущих доплату (смета > фактического прихода), цветная часть бара — прибыль по факту,
     серый хвост — недоплаченная часть (остаток по смете). -->
<template>
  <PagesCabinetUiCardsCard title="Прибыльность объектов" flush>
    <template #icon><Icon name="mdi:chart-bar" size="18" /></template>

    <div v-if="hasData" class="pr">
      <div class="pr__cols">

        <!-- Левая колонка: прибыльность завершённых объектов -->
        <div class="pr__col">
          <div v-if="rows.length" class="pr__section">
            <div class="pr__section-head">
              <Icon name="mdi:chart-bar" size="14" /> Топ по прибыли после доплаты
            </div>
            <PagesCabinetDashboardsAdminDashChart :build="buildChart" :height="chartHeight" />
          </div>

          <div v-if="worst.length" class="pr__section">
            <div class="pr__warn-head"><Icon name="mdi:trending-down" size="14" /> Убыточные объекты</div>
            <NuxtLink v-for="o in worst" :key="o.id" :to="`/cabinet/objects/${o.id}`" class="pr__row" :title="profitTitle(o)">
              <span class="pr__name">{{ o.name }}</span>
              <span class="pr__val pr__val--neg">{{ dashMoney(o.expectedProfit) }}</span>
            </NuxtLink>
          </div>

          <div v-if="perMonth.length" class="pr__section">
            <div class="pr__section-head">
              <Icon name="mdi:calendar-clock" size="14" /> Топ по прибыли в месяц
            </div>
            <NuxtLink
              v-for="o in perMonth"
              :key="o.id"
              :to="`/cabinet/objects/${o.id}`"
              class="pr__row pr__row--neutral pr__pm"
              :title="perMonthTitle(o)"
            >
              <span class="pr__name">{{ o.name }}</span>
              <span class="pr__pm-val">{{ dashMoney(o.profitPerMonth) }}/мес</span>
              <span class="pr__pm-margin">
                {{ o.marginPerMonth === null ? '—' : `${o.marginPerMonth.toLocaleString('ru-RU')}%/мес` }}
              </span>
            </NuxtLink>
            <div class="pr__hint">
              Прибыль после доплаты и маржа, делённые на длительность объекта (мес.) —
              чтобы честно сравнивать объекты разной длительности
            </div>
          </div>
        </div>

        <!-- Правая колонка: оплаты по объектам -->
        <div class="pr__col">
          <div v-if="awaiting.count" class="pr__section">
            <div class="pr__section-head" title="Смета минус фактический приход по завершённым объектам">
              <Icon name="mdi:cash-clock" size="14" />
              <span>
                Ждут доплату: {{ awaiting.count }} {{ dashPlural(awaiting.count, ['объект', 'объекта', 'объектов']) }}
              </span>
              <strong class="pr__section-total">{{ dashMoney(awaiting.total) }}</strong>
            </div>
            <NuxtLink
              v-for="o in awaiting.list"
              :key="o.id"
              :to="`/cabinet/objects/${o.id}`"
              class="pr__row pr__row--neutral"
              :title="profitTitle(o)"
            >
              <span class="pr__name">{{ o.name }}</span>
              <span class="pr__val pr__val--neutral">{{ dashMoney(o.receivable) }}</span>
            </NuxtLink>
            <div v-if="awaitingMore.count" class="pr__more">
              и ещё {{ awaitingMore.count }} {{ dashPlural(awaitingMore.count, ['объект', 'объекта', 'объектов']) }}
              на {{ dashMoney(awaitingMore.total) }}
            </div>
          </div>

          <div v-if="inWork.count" class="pr__section">
            <div class="pr__section-head" title="Смета минус фактический приход по объектам в работе">
              <Icon name="mdi:cash-plus" size="14" />
              <span>
                В работе: {{ inWork.count }} {{ dashPlural(inWork.count, ['объект', 'объекта', 'объектов']) }}
              </span>
              <strong class="pr__section-total">{{ dashMoney(inWork.total) }}</strong>
            </div>
            <div class="pr__hint">Сколько ещё приходов предстоит получить (смета − фактический приход)</div>
            <NuxtLink
              v-for="o in inWork.list"
              :key="o.id"
              :to="`/cabinet/objects/${o.id}`"
              class="pr__row pr__row--neutral"
              :title="inWorkTitle(o)"
            >
              <span class="pr__name">{{ o.name }}</span>
              <span class="pr__val pr__val--neutral">{{ dashMoney(o.expected) }}</span>
            </NuxtLink>
            <div v-if="inWorkMore.count" class="pr__more">
              и ещё {{ inWorkMore.count }} {{ dashPlural(inWorkMore.count, ['объект', 'объекта', 'объектов']) }}
              на {{ dashMoney(inWorkMore.total) }}
            </div>
          </div>
        </div>

      </div>
    </div>
    <PagesCabinetDashboardsAdminStateBlock v-else icon="mdi:chart-bar" text="Пока нет завершённых объектов с приходом и объектов в работе со сметой" />

    <template #footer>Завершённые объекты · серым — недоплаченная часть (смета − приход)</template>
  </PagesCabinetUiCardsCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { EChartsOption } from 'echarts'
import type {
  AdminDashboardData, DashChartColors, DashProfitRow,
  DashProfitPerMonthRow, DashExpectedPaymentRow
} from '~/types/adminDashboard'

const props = defineProps<{ data: AdminDashboardData }>()

const BAR_COLOR = '#3dd68c'
const BAR_AWAITING_COLOR = '#8a94a6'

const best = computed(() => props.data.profitability.best)
const worst = computed(() => props.data.profitability.worst)
const perMonth = computed(() => props.data.profitability.perMonth)
const awaiting = computed(() => props.data.payments.awaiting)
const inWork = computed(() => props.data.payments.inWork)
const rows = computed(() => [...best.value].reverse()) // на горизонтальной диаграмме первый — снизу
const hasData = computed(() =>
  best.value.length > 0 || worst.value.length > 0 ||
  awaiting.value.count > 0 || inWork.value.count > 0
)
const chartHeight = computed(() => Math.max(120, rows.value.length * 34 + 20))

/** Должники, не попавшие в топ-список (считаем по разнице с общей суммой) */
const awaitingMore = computed(() => {
  const listTotal = awaiting.value.list.reduce((s, r) => s + r.receivable, 0)
  return {
    count: Math.max(0, awaiting.value.count - awaiting.value.list.length),
    total: Math.max(0, awaiting.value.total - listTotal)
  }
})

/** Объекты в работе, не попавшие в топ-список */
const inWorkMore = computed(() => {
  const listTotal = inWork.value.list.reduce((s, r) => s + r.expected, 0)
  return {
    count: Math.max(0, inWork.value.count - inWork.value.list.length),
    total: Math.max(0, inWork.value.total - listTotal)
  }
})

/** Текстовая расшифровка прибыли для title/тултипа (плоский текст) */
function profitTitle(r: DashProfitRow): string {
  const parts = [`Прибыль по факту: ${dashMoney(r.profit)}`]
  if (r.receivable > 0) parts.push(`Ждём доплату: ${dashMoney(r.receivable)}`)
  parts.push(`После доплаты: ${dashMoney(r.expectedProfit)}`)
  if (r.budget > 0) parts.push(`Смета: ${dashMoney(r.budget)}`)
  return parts.join(' · ')
}

/** Расшифровка строки «Топ по прибыли в месяц» */
function perMonthTitle(r: DashProfitPerMonthRow): string {
  const margin = r.margin === null ? '—' : `${r.margin.toLocaleString('ru-RU')}%`
  const marginPm = r.marginPerMonth === null ? '—' : `${r.marginPerMonth.toLocaleString('ru-RU')}%/мес`
  const months = r.months.toLocaleString('ru-RU', { maximumFractionDigits: 1 })
  return `${profitTitle(r)} · Длительность: ${months} мес.` +
    ` · Прибыль в месяц: ${dashMoney(r.profitPerMonth)} · Маржа в месяц: ${marginPm} · Маржа: ${margin}`
}

/** Расшифровка строки «В работе» */
function inWorkTitle(r: DashExpectedPaymentRow): string {
  return `Смета: ${dashMoney(r.budget)} · Приход: ${dashMoney(r.income)} · Ожидается: ${dashMoney(r.expected)}`
}

/**
 * Делит бар на полученную (цветную) часть и недоплаченную (серую).
 * Серая часть не может превышать итоговый бар: если факт. прибыль отрицательная,
 * бар целиком серый — вся прибыль ещё не получена.
 */
function barParts(r: DashProfitRow): { paid: number; unpaid: number } {
  const unpaid = Math.min(r.receivable, r.expectedProfit)
  return { paid: r.expectedProfit - unpaid, unpaid }
}

function buildChart(c: DashChartColors): EChartsOption {
  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: any) => {
        const r = rows.value[params[0].dataIndex]!
        const margin = r.margin === null ? '—' : `${r.margin.toLocaleString('ru-RU')}%`
        const finished = r.completedDate ? `<br/>Завершён: ${dashDate(r.completedDate)}` : ''
        if (r.receivable > 0) {
          return `<b>${r.name}</b>` +
            `<br/>Прибыль по факту: ${dashMoney(r.profit)}` +
            `<br/>Ждём доплату: <b>${dashMoney(r.receivable)}</b>` +
            `<br/>После доплаты: <b>${dashMoney(r.expectedProfit)}</b>` +
            `<br/>Приход: ${dashMoney(r.income)}<br/>Смета: ${dashMoney(r.budget)}<br/>Маржа: ${margin}${finished}`
        }
        return `<b>${r.name}</b><br/>Прибыль: <b>${dashMoney(r.expectedProfit)}</b><br/>Приход: ${dashMoney(r.income)}<br/>Маржа: ${margin}${finished}`
      }
    },
    grid: { left: 4, right: 70, top: 4, bottom: 4, containLabel: true },
    xAxis: { type: 'value', show: false },
    yAxis: {
      type: 'category',
      data: rows.value.map(r => r.name),
      axisLabel: { color: c.text, fontSize: 12, width: 130, overflow: 'truncate' },
      axisTick: { show: false },
      axisLine: { show: false }
    },
    series: [
      {
        name: 'Прибыль по факту',
        type: 'bar',
        stack: 'profit',
        barMaxWidth: 14,
        data: rows.value.map(r => {
          const { paid, unpaid } = barParts(r)
          return {
            value: paid,
            // Скругление — только у правого края всего бара (если серого хвоста нет)
            itemStyle: { color: BAR_COLOR, borderRadius: unpaid > 0 ? 0 : [0, 4, 4, 0] }
          }
        }),
        label: {
          show: true, position: 'right', color: c.text, fontSize: 11,
          // Подпись итога рисует правый (серый) сегмент; у полностью оплаченных — этот
          formatter: (p: any) => {
            const r = rows.value[p.dataIndex]!
            return r.receivable > 0 ? '' : dashMoneyShort(r.expectedProfit)
          }
        }
      },
      {
        name: 'Ждём доплату',
        type: 'bar',
        stack: 'profit',
        barMaxWidth: 14,
        data: rows.value.map(r => {
          const { unpaid } = barParts(r)
          return {
            value: unpaid,
            itemStyle: { color: BAR_AWAITING_COLOR, borderRadius: [0, 4, 4, 0] }
          }
        }),
        label: {
          show: true, position: 'right', color: c.text, fontSize: 11,
          formatter: (p: any) => {
            const r = rows.value[p.dataIndex]!
            return r.receivable > 0 ? dashMoneyShort(r.expectedProfit) : ''
          }
        }
      }
    ]
  }
}
</script>

<style lang="scss" scoped>
.pr { padding: 14px 16px; }

.pr__cols {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
  gap: 20px;
  align-items: start;

  @media (max-width: 900px) { grid-template-columns: minmax(0, 1fr); }
}

.pr__col {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.pr__section {
  display: flex;
  flex-direction: column;
  gap: 5px;

  & + & {
    padding-top: 12px;
    border-top: 1px solid var(--crm-border);
  }
}

.pr__section-head {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: var(--crm-text-sm);
  font-weight: 600;
  color: var(--crm-text-secondary);
}

.pr__section-total {
  margin-left: auto;
  font-weight: 700;
  color: var(--crm-text-primary);
  flex-shrink: 0;
}

.pr__warn-head {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: var(--crm-text-sm);
  font-weight: 600;
  color: var(--crm-danger);
}

.pr__hint {
  font-size: var(--crm-text-sm);
  color: var(--crm-text-muted);
}

.pr__more {
  font-size: var(--crm-text-sm);
  color: var(--crm-text-muted);
}

.pr__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 10px;
  background: var(--crm-danger-dim);
  border-radius: var(--crm-radius-md);
  text-decoration: none;
  transition: var(--crm-transition);

  &:hover { filter: brightness(1.15); }

  &--neutral {
    background: var(--crm-bg-elevated);
  }
}

.pr__name {
  min-width: 0;
  font-size: var(--crm-text-sm);
  color: var(--crm-text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.pr__val {
  font-size: var(--crm-text-sm);
  font-weight: 700;
  flex-shrink: 0;
  &--neg { color: var(--crm-danger); }
  &--neutral { color: var(--crm-text-secondary); }
}

// Строка топа по прибыли в месяц: название | прибыль/мес | маржа/мес
.pr__pm {
  justify-content: flex-start;

  .pr__name { flex: 1; }
}

.pr__pm-val {
  flex-shrink: 0;
  font-size: var(--crm-text-sm);
  font-weight: 700;
  color: var(--crm-text-primary);
}

.pr__pm-margin {
  flex-shrink: 0;
  width: 70px;
  text-align: right;
  font-size: var(--crm-text-sm);
  color: var(--crm-text-secondary);
}
</style>
