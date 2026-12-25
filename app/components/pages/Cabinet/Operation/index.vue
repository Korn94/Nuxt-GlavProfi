<!-- app/components/pages/Cabinet/Operation/index.vue -->
<template>
  <div class="operation-page">

    <!-- ❌ Нет прав на просмотр -->
    <UiAccessDeniedBlock v-if="isMounted && !canView" />

    <!-- ✅ Есть права — показываем контент -->
    <template v-else>
      <!-- Заголовок -->
      <PagesCabinetUiLayoutPageTitle title="Операции" icon="mdi:swap-horizontal">
        <template #actions>
          <!-- Кнопки создания — только если есть canCreate -->
          <template v-if="isMounted && canCreate">
            <button class="crm-btn crm-btn--expense" @click="showExpenseModal = true">
              <Icon name="mdi:minus" size="15" />
              Расход
            </button>
            <button class="crm-btn crm-btn--income" @click="showIncomeModal = true">
              <Icon name="mdi:plus" size="15" />
              Приход
            </button>
          </template>
        </template>
      </PagesCabinetUiLayoutPageTitle>

      <div class="operation-page__content">

        <!-- Фильтр дат -->
        <div class="operation-page__filter">
          <PagesCabinetOperationDateFilter 
            :start-date="startDate" 
            :end-date="endDate"
            @update:start-date="startDate = $event" 
            @update:end-date="endDate = $event" 
            @apply="applyFilter"
            @reset="resetFilter" 
          />
        </div>

        <!-- Баланс -->
        <PagesCabinetOperationBalanceSummary 
          :balance="balance" 
          :loading="loadingBalance" 
          :error="errorBalance"
          :expense-stats="expenseStats" 
        />

        <!-- Список операций (по 20 на страницу, дозагрузка по достижению конца колонки) -->
        <PagesCabinetOperationOperationsList
          :expenses="expenses"
          :comings="comings"
          :expenses-total="expensesTotal"
          :comings-total="comingsTotal"
          :loading-expenses="loadingExpenses"
          :loading-comings="loadingComings"
          :loading-more-expenses="loadingMoreExpenses"
          :loading-more-comings="loadingMoreComings"
          :load-more-error-expenses="loadMoreErrorExpenses"
          :load-more-error-comings="loadMoreErrorComings"
          :error-expenses="errorExpenses"
          :error-comings="errorComings"
          :object-labels="objectLabels"
          @filter-type="handleExpenseTypeFilter"
          @load-more-expenses="loadMoreExpenses"
          @load-more-comings="loadMoreComings"
        />

      </div>

      <!-- Модальные окна — только если есть canCreate -->
      <template v-if="isMounted && canCreate">
        <PagesCabinetOperationAddExpense 
          :is-open="showExpenseModal" 
          @close="showExpenseModal = false"
          @expense-added="handleExpenseAdded" 
        />
        <PagesCabinetOperationAddIncome 
          :is-open="showIncomeModal" 
          @close="showIncomeModal = false"
          @income-added="handleIncomeAdded" 
        />
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useApi } from '~/composables/useApi'
import { usePermissions } from '~/composables/usePermissions'
import { useNotifications } from '~/composables/useNotifications'

// ============================================
// ИНИЦИАЛИЗАЦИЯ
// ============================================

const api = useApi()
const router = useRouter()
const notifications = useNotifications()
const { can } = usePermissions()

// ============================================
// 🛡️ ЗАЩИТА ОТ HYDRATION MISMATCH
// ============================================

const isMounted = ref(false)

// ============================================
// ПРАВА ДОСТУПА
// ============================================

const canView = computed(() => can('operations', 'view'))
const canCreate = computed(() => can('operations', 'create'))

// ============================================
// СОСТОЯНИЕ
// ============================================

// ── Фильтры ─────────────────────────────────────────────────────────
const startDate = ref('')
const endDate = ref('')

// ── Баланс ──────────────────────────────────────────────────────────
const balance = ref<any>(null)
const loadingBalance = ref(true)
const errorBalance = ref<string | null>(null)

// ── Операции ────────────────────────────────────────────────────────
// Грузим страницами по OPERATIONS_PAGE_SIZE; следующая страница — при
// достижении конца колонки (см. OperationsList.vue → useLoadSentinel).
const OPERATIONS_PAGE_SIZE = 20

const expenses = ref<any[]>([])
const expensesTotal = ref(0)
const loadingExpenses = ref(false)
const loadingMoreExpenses = ref(false)
const errorExpenses = ref<string | null>(null)
const loadMoreErrorExpenses = ref<string | null>(null)

const comings = ref<any[]>([])
const comingsTotal = ref(0)
const loadingComings = ref(false)
const loadingMoreComings = ref(false)
const errorComings = ref<string | null>(null)
const loadMoreErrorComings = ref<string | null>(null)

const hasMoreExpenses = computed(() => expenses.value.length < expensesTotal.value)
const hasMoreComings = computed(() => comings.value.length < comingsTotal.value)

// Поколение запроса: сброс списка (фильтр, добавление операции) инкрементирует
// счётчик, и ответы «старых» запросов игнорируются — иначе дозагрузка могла бы
// дописать строки в уже отфильтрованный список.
let expensesRequestSeq = 0
let comingsRequestSeq = 0

// ── Статистика ───────────────────────────────────────────────────────
const expenseStats = ref<any[]>([])

// ── Справочники ─────────────────────────────────────────────────────
const objectLabels = ref<Record<number, string>>({})

// ── UI ───────────────────────────────────────────────────────────────
const showExpenseModal = ref(false)
const showIncomeModal = ref(false)
const selectedExpenseType = ref('')

// ============================================
// ФИЛЬТРАЦИЯ
// ============================================
// Фильтры по датам и категории расходов применяются на сервере
// (GET /api/expenses, GET /api/comings): клиентская фильтрация массива
// несовместима с постраничной выдачей — считался бы только загруженный срез.

// ============================================
// API ЗАПРОСЫ
// ============================================

function getParams() {
  return startDate.value && endDate.value
    ? { startDate: startDate.value, endDate: endDate.value }
    : {}
}

/** Параметры страницы расходов: даты + категория (фильтруется на сервере) */
function getExpensePageParams(offset: number) {
  return {
    ...getParams(),
    ...(selectedExpenseType.value ? { expenseType: selectedExpenseType.value } : {}),
    limit: OPERATIONS_PAGE_SIZE,
    offset
  }
}

/** Параметры страницы приходов: даты + пагинация */
function getComingPageParams(offset: number) {
  return { ...getParams(), limit: OPERATIONS_PAGE_SIZE, offset }
}

/**
 * Обработка 403 ошибки — права отозвали во время работы
 */
function handle403(error: any, resourceName: string): boolean {
  if (error?.statusCode === 403) {
    notifications.error(`У вас больше нет прав для просмотра: ${resourceName}`, 'Доступ запрещён')
    router.push('/cabinet')
    return true
  }
  return false
}

async function loadBalance() {
  loadingBalance.value = true
  errorBalance.value = null
  try {
    balance.value = await api.get('/api/balance', { params: getParams() })
  } catch (e: any) {
    if (!handle403(e, 'баланс')) {
      errorBalance.value = 'Не удалось загрузить баланс'
    }
  } finally {
    loadingBalance.value = false
  }
}

/**
 * Первая страница расходов — она же сброс списка
 * (смена фильтра, добавление расхода). Ответы устаревших запросов
 * игнорируются по expensesRequestSeq.
 */
async function loadExpenses() {
  const seq = ++expensesRequestSeq
  loadingExpenses.value = true
  loadingMoreExpenses.value = false
  loadMoreErrorExpenses.value = null
  errorExpenses.value = null
  try {
    const data = await api.get<{ expenses: any[]; total: number }>('/api/expenses', {
      params: getExpensePageParams(0)
    })
    if (seq !== expensesRequestSeq) return
    expenses.value = Array.isArray(data?.expenses) ? data.expenses : []
    expensesTotal.value = Number(data?.total ?? expenses.value.length)
  } catch (e: any) {
    if (seq !== expensesRequestSeq) return
    if (!handle403(e, 'расходы')) {
      errorExpenses.value = 'Не удалось загрузить расходы'
      expenses.value = []
      expensesTotal.value = 0
    }
  } finally {
    if (seq === expensesRequestSeq) loadingExpenses.value = false
  }
}

/** Дозагрузка следующей страницы расходов (по достижению конца колонки) */
async function loadMoreExpenses() {
  if (loadingExpenses.value || loadingMoreExpenses.value || !hasMoreExpenses.value) return
  const seq = expensesRequestSeq
  loadingMoreExpenses.value = true
  loadMoreErrorExpenses.value = null
  try {
    const data = await api.get<{ expenses: any[]; total: number }>('/api/expenses', {
      params: getExpensePageParams(expenses.value.length)
    })
    if (seq !== expensesRequestSeq) return
    const items = Array.isArray(data?.expenses) ? data.expenses : []
    expenses.value = [...expenses.value, ...items]
    // Пустая страница = данных больше нет: останавливаем автодогрузку,
    // даже если total успел разойтись (записи удалили между запросами)
    expensesTotal.value = items.length
      ? Number(data?.total ?? expenses.value.length)
      : expenses.value.length
  } catch (e: any) {
    if (seq !== expensesRequestSeq) return
    handle403(e, 'расходы')
    // Останавливаем автоповторы маркера: в конце списка появится «повторить»,
    // уже загруженные строки не пропадают
    loadMoreErrorExpenses.value = 'Не удалось догрузить расходы'
    console.error('[Операции] Ошибка дозагрузки расходов:', e)
  } finally {
    if (seq === expensesRequestSeq) loadingMoreExpenses.value = false
  }
}

/**
 * Первая страница приходов — она же сброс списка
 * (смена периода, добавление прихода).
 */
async function loadComings() {
  const seq = ++comingsRequestSeq
  loadingComings.value = true
  loadingMoreComings.value = false
  loadMoreErrorComings.value = null
  errorComings.value = null
  try {
    const data = await api.get<{ comings: any[]; total: number }>('/api/comings', {
      params: getComingPageParams(0)
    })
    if (seq !== comingsRequestSeq) return
    comings.value = Array.isArray(data?.comings) ? data.comings : []
    comingsTotal.value = Number(data?.total ?? comings.value.length)
  } catch (e: any) {
    if (seq !== comingsRequestSeq) return
    if (!handle403(e, 'приходы')) {
      errorComings.value = 'Не удалось загрузить приходы'
      comings.value = []
      comingsTotal.value = 0
    }
  } finally {
    if (seq === comingsRequestSeq) loadingComings.value = false
  }
}

/** Дозагрузка следующей страницы приходов (по достижению конца колонки) */
async function loadMoreComings() {
  if (loadingComings.value || loadingMoreComings.value || !hasMoreComings.value) return
  const seq = comingsRequestSeq
  loadingMoreComings.value = true
  loadMoreErrorComings.value = null
  try {
    const data = await api.get<{ comings: any[]; total: number }>('/api/comings', {
      params: getComingPageParams(comings.value.length)
    })
    if (seq !== comingsRequestSeq) return
    const items = Array.isArray(data?.comings) ? data.comings : []
    comings.value = [...comings.value, ...items]
    // Пустая страница = данных больше нет (защита от бесконечного автоповтора)
    comingsTotal.value = items.length
      ? Number(data?.total ?? comings.value.length)
      : comings.value.length
  } catch (e: any) {
    if (seq !== comingsRequestSeq) return
    handle403(e, 'приходы')
    // Останавливаем автоповторы маркера: в конце списка появится «повторить»
    loadMoreErrorComings.value = 'Не удалось догрузить приходы'
    console.error('[Операции] Ошибка дозагрузки приходов:', e)
  } finally {
    if (seq === comingsRequestSeq) loadingMoreComings.value = false
  }
}

async function loadExpenseStats() {
  try {
    expenseStats.value = await api.get<any[]>('/api/expenses/stats', { params: getParams() }) || []
  } catch (e: any) {
    if (!handle403(e, 'статистика расходов')) {
      console.error('[Операции] Ошибка загрузки статистики:', e)
    }
  }
}

async function loadObjectLabels() {
  try {
    const data = await api.get<any[]>('/api/objects')
    ;(data || []).forEach((obj: any) => { 
      objectLabels.value[obj.id] = obj.name 
    })
  } catch (e: any) {
    // Для справочника объектов не делаем редирект при 403,
    // т.к. это вспомогательные данные
    if (e?.statusCode !== 403) {
      console.error('[Операции] Ошибка загрузки объектов:', e)
    }
  }
}

// ============================================
// УПРАВЛЕНИЕ ФИЛЬТРАМИ
// ============================================

function applyFilter() {
  if (!startDate.value || !endDate.value) return
  loadBalance()
  loadExpenses()
  loadComings()
  loadExpenseStats()
}

function resetFilter() {
  startDate.value = ''
  endDate.value = ''
  loadBalance()
  loadExpenses()
  loadComings()
  loadExpenseStats()
}

// ============================================
// ОБРАБОТКА СОБЫТИЙ
// ============================================

function handleExpenseTypeFilter(type: string) {
  if (selectedExpenseType.value === type) return
  selectedExpenseType.value = type
  // Категория фильтруется на сервере — перезагружаем расходы с первой страницы
  loadExpenses()
}

function handleExpenseAdded() {
  loadExpenses()
  loadBalance()
  loadExpenseStats()
}

function handleIncomeAdded() {
  loadComings()
  loadBalance()
}

// ============================================
// ЖИЗНЕННЫЙ ЦИКЛ
// ============================================

onMounted(async () => {
  // ✅ Устанавливаем флаг ПОСЛЕ монтирования
  isMounted.value = true
  
  // Загружаем данные только если есть права на просмотр
  if (canView.value) {
    loadBalance()
    loadExpenseStats()
    loadObjectLabels()
    loadExpenses()
    loadComings()
  }
})
</script>

<style lang="scss" scoped>
.operation-page {
  display: flex;
  flex-direction: column;
  min-height: 100%;

  &__content {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 20px 24px;
  }

  &__filter {
    background: var(--crm-bg-surface);
    border: 1px solid var(--crm-border);
    border-radius: var(--crm-radius-lg);
    padding: 14px 16px;
  }
}

// ── Кнопки действий ─────────────────────────────────────────────────
.crm-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border-radius: var(--crm-radius-md);
  font-size: var(--crm-text-sm);
  font-weight: 600;
  cursor: pointer;
  transition: var(--crm-transition);

  &--expense {
    background: var(--crm-danger-dim);
    border: 1px solid rgba(242, 95, 92, 0.35);
    color: var(--crm-danger);

    &:hover {
      background: rgba(242, 95, 92, 0.25);
    }
  }

  &--income {
    background: var(--crm-success-dim);
    border: 1px solid rgba(61, 214, 140, 0.35);
    color: var(--crm-success);

    &:hover {
      background: rgba(61, 214, 140, 0.25);
    }
  }
}

@media (max-width: 767.98px) {
  .operation-page__content {
    padding: 16px;
  }
}
</style>