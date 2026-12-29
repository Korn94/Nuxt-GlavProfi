<!-- app/components/pages/Cabinet/dashboards/admin/TasksCard.vue -->
<!-- Задачи с досок: открытые, мои, просроченные -->
<template>
  <PagesCabinetUiCardsCard title="Задачи" flush>
    <template #icon><Icon name="mdi:clipboard-check-outline" size="18" /></template>
    <template #actions>
      <NuxtLink to="/cabinet/boards" class="crm-btn crm-btn--ghost crm-btn--sm">
        Доски <Icon name="mdi:arrow-right" size="14" />
      </NuxtLink>
    </template>

    <div class="tk">
      <div class="tk__stats">
        <div class="tk__stat"><span class="tk__num">{{ tasks.open }}</span><span class="tk__lbl">Открытые</span></div>
        <div class="tk__stat"><span class="tk__num">{{ tasks.mine }}</span><span class="tk__lbl">Мои</span></div>
        <div class="tk__stat" :class="{ 'tk__stat--bad': tasks.overdue > 0 }">
          <span class="tk__num">{{ tasks.overdue }}</span><span class="tk__lbl">Просрочены</span>
        </div>
      </div>

      <div v-if="tasks.overdueList.length" class="tk__list">
        <NuxtLink v-for="t in tasks.overdueList" :key="t.id" to="/cabinet/boards" class="tk__row">
          <!-- Место под шкалу резервируем всегда (строки списка выровнены),
               саму шкалу показываем только у задач с заданным приоритетом -->
          <span class="tk__prio">
            <PagesCabinetBoardsTaskPriorityScale
              v-if="hasBoardTaskPriority(t.priority)"
              variant="bar"
              :model-value="t.priority"
            />
          </span>
          <span class="tk__main">
            <span class="tk__title">{{ t.title }}</span>
            <span class="tk__sub">{{ t.assigneeName || 'Не назначено' }}</span>
          </span>
          <span class="tk__date">{{ dashDate(t.dueDate) }}</span>
        </NuxtLink>
      </div>
      <PagesCabinetDashboardsAdminStateBlock v-else compact icon="mdi:check-circle-outline" text="Просроченных задач нет" />
    </div>
  </PagesCabinetUiCardsCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { AdminDashboardData } from '~/types/adminDashboard'
import { hasBoardTaskPriority } from 'shared/types/boards'

const props = defineProps<{ data: AdminDashboardData }>()
const tasks = computed(() => props.data.tasks)
</script>

<style lang="scss" scoped>
.tk__stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  border-bottom: 1px solid var(--crm-border);
}

.tk__stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 14px 16px;
  border-right: 1px solid var(--crm-border);
  &:last-child { border-right: none; }
  &--bad .tk__num { color: var(--crm-danger); }
}

.tk__num { font-size: var(--crm-text-xl); font-weight: 700; color: var(--crm-text-primary); line-height: 1.1; }
.tk__lbl { font-size: var(--crm-text-xs); color: var(--crm-text-muted); }

.tk__list { display: flex; flex-direction: column; padding: 6px 8px 8px; }

.tk__row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: var(--crm-radius-md);
  text-decoration: none;
  transition: var(--crm-transition);
  &:hover { background: var(--crm-bg-elevated); }
}

// Шкала приоритета (10 прямоугольников) — тот же вид, что на карточке задачи
.tk__prio {
  display: flex;
  align-items: center;
  width: 46px;
  flex-shrink: 0;
}

.tk__main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }

.tk__title {
  font-size: var(--crm-text-sm);
  color: var(--crm-text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tk__sub { font-size: var(--crm-text-xs); color: var(--crm-text-muted); }
.tk__date { font-size: var(--crm-text-xs); font-weight: 600; color: var(--crm-danger); flex-shrink: 0; }
</style>
