<!-- app/components/pages/Cabinet/Objects/GroupFinanceBreakdown.vue -->
<template>
  <div class="group-finance">
    <div class="group-finance__header">
      <div class="group-finance__title">
        <Icon name="mdi:finance" size="16" />
        Разбивка по объектам
      </div>
      <span class="group-finance__count">{{ objects.length }}</span>
    </div>

    <div class="group-finance__table-wrap">
      <table class="group-finance__table">
        <thead>
          <tr>
            <th>Объект</th>
            <th>Приход</th>
            <th>Работы</th>
            <th>Материалы</th>
            <th>Баланс</th>
            <th>Смета</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="obj in objects" :key="obj.id">
            <td class="gf-object">
              <NuxtLink :to="`/cabinet/objects/${obj.id}`" class="gf-link">
                <span class="gf-dot" :class="`gf-dot--${obj.status}`" />
                <span class="gf-name">{{ obj.name }}</span>
                <span v-if="obj.address" class="gf-address">{{ obj.address }}</span>
              </NuxtLink>
            </td>
            <td class="pos">{{ money(obj.finance?.totalIncome) }}</td>
            <td class="neg">{{ money(obj.finance?.totalWorks) }}</td>
            <td :class="materialBalance(obj) >= 0 ? 'pos' : 'neg'">{{ money(materialBalance(obj)) }}</td>
            <td :class="(obj.finance?.totalBalance || 0) >= 0 ? 'pos' : 'neg'">
              {{ money(obj.finance?.totalBalance) }}
            </td>
            <td>{{ money(obj.finance?.budgetTotal) }}</td>
          </tr>
        </tbody>
        <tfoot v-if="totals">
          <tr>
            <td>Итого по организации</td>
            <td class="pos">{{ money(totals.totalIncome) }}</td>
            <td class="neg">{{ money(totals.totalWorks) }}</td>
            <td :class="totals.materialBalance >= 0 ? 'pos' : 'neg'">{{ money(totals.materialBalance) }}</td>
            <td :class="totals.totalBalance >= 0 ? 'pos' : 'neg'">{{ money(totals.totalBalance) }}</td>
            <td>{{ money(totals.budgetTotal) }}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  objects: any[]
  totals?: any | null
}>()

function money(value: any) {
  return new Intl.NumberFormat('ru-RU').format(Number(value) || 0) + ' ₽'
}

function materialBalance(obj: any) {
  return (Number(obj.finance?.materialIncoming) || 0) - (Number(obj.finance?.materialOutgoing) || 0)
}
</script>

<style lang="scss" scoped>
.group-finance {
  background: var(--crm-bg-surface);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-lg);
  overflow: hidden;

  &__header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 12px 16px;
    border-bottom: 1px solid var(--crm-border);
    background: var(--crm-bg-elevated);
  }

  &__title {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: var(--crm-text-md);
    font-weight: 600;
    color: var(--crm-text-primary);
  }

  &__count {
    font-size: var(--crm-text-xs);
    font-weight: 700;
    padding: 1px 7px;
    border-radius: 10px;
    background: var(--crm-bg-overlay);
    border: 1px solid var(--crm-border-hover);
    color: var(--crm-text-muted);
  }

  &__table-wrap {
    overflow-x: auto;
  }

  &__table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--crm-text-sm);

    th,
    td {
      padding: 9px 14px;
      text-align: right;
      white-space: nowrap;
      border-bottom: 1px solid var(--crm-border);
    }

    th {
      font-size: var(--crm-text-xs);
      font-weight: 600;
      color: var(--crm-text-muted);
      text-transform: uppercase;
      letter-spacing: .04em;
      background: var(--crm-bg-elevated);
    }

    th:first-child,
    td:first-child {
      text-align: left;
    }

    tbody tr:hover {
      background: var(--crm-bg-elevated);
    }

    tfoot td {
      font-weight: 700;
      color: var(--crm-text-primary);
      border-bottom: none;
      background: var(--crm-bg-elevated);
    }
  }
}

.gf-object {
  min-width: 220px;
}

.gf-link {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--crm-text-primary);
  text-decoration: none;

  &:hover .gf-name {
    color: var(--crm-accent);
  }
}

.gf-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
  background: var(--crm-text-disabled);

  &--active { background: var(--crm-success); }
  &--waiting { background: var(--crm-warning); }
  &--completed { background: var(--crm-text-muted); }
  &--canceled { background: var(--crm-danger); }
}

.gf-name {
  font-weight: 600;
  transition: var(--crm-transition);
}

.gf-address {
  font-size: var(--crm-text-xs);
  color: var(--crm-text-muted);
  max-width: 260px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.pos {
  color: var(--crm-success);
}

.neg {
  color: var(--crm-danger);
}
</style>
