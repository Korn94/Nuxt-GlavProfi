<!-- app/components/pages/Cabinet/Invoices/List.vue -->
<template>
  <div class="inv-page">
    <PageTitle title="Счета" icon="mdi:receipt-text-outline" :badge="total">
      <template #actions>
        <button class="crm-btn crm-btn--accent crm-btn--sm" @click="goCreate">
          <Icon name="mdi:plus" size="14" /> Выставить счёт
        </button>
      </template>
    </PageTitle>

    <div class="inv-page__body">
      <div class="inv-toolbar">
        <div class="inv-search">
          <Icon name="mdi:magnify" size="16" class="inv-search__icon" />
          <input
            v-model="search"
            type="text"
            class="inv-input"
            placeholder="Поиск: номер, покупатель, ИНН…"
            autocomplete="off"
            @input="onSearchInput"
          />
        </div>

        <div class="inv-chips">
          <button
            v-for="item in statusFilters"
            :key="item.value"
            type="button"
            :class="['inv-chip', { 'inv-chip--active': statusFilter === item.value }]"
            @click="setStatusFilter(item.value)"
          >
            {{ item.label }}
          </button>
        </div>

        <select v-model="yearFilter" class="inv-input inv-select" @change="onYearChange">
          <option value="">Все годы</option>
          <option v-for="y in yearOptions" :key="y" :value="String(y)">{{ y }}</option>
        </select>
      </div>

      <div v-if="loading" class="inv-state"><span class="inv-spinner" /> Загрузка счетов…</div>
      <div v-else-if="error" class="inv-state inv-state--error">{{ error }}</div>
      <div v-else-if="!invoices.length" class="inv-state">
        <Icon name="mdi:receipt-text-outline" size="28" />
        <span>Счетов пока нет — нажмите «Выставить счёт»</span>
      </div>

      <div v-else class="inv-table-wrap">
        <table class="inv-table">
          <thead>
            <tr>
              <th>№</th>
              <th>Дата</th>
              <th>Покупатель</th>
              <th>Сумма</th>
              <th>Статус</th>
              <th>Объект</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="inv in invoices" :key="inv.id" class="inv-row" @click="openInvoice(inv.id)">
              <td class="cell-number">{{ inv.number }}</td>
              <td class="cell-date">{{ formatDateRu(inv.invoiceDate) }}</td>
              <td class="cell-buyer">
                <span class="cell-buyer__name">{{ inv.buyerName }}</span>
                <span v-if="inv.buyerInn" class="cell-buyer__inn">ИНН {{ inv.buyerInn }}</span>
              </td>
              <td class="cell-amount">{{ formatInvoiceMoney(inv.total) }}</td>
              <td>
                <span :class="['inv-status', `inv-status--${inv.status}`]">
                  {{ INVOICE_STATUS_LABELS[inv.status] || inv.status }}
                </span>
              </td>
              <td class="cell-object" @click.stop>
                <NuxtLink
                  v-if="inv.objectId"
                  :to="`/cabinet/objects/${inv.objectId}?tab=documents`"
                  class="cell-object__link"
                  title="Открыть объект (вкладка «Документы»)"
                >{{ objectName(inv.objectId) }}</NuxtLink>
                <span v-else>—</span>
              </td>
              <td class="cell-actions" @click.stop>
                <!-- Флекс внутри ячейки: сама <td> обязана остаться table-cell, иначе рушится сетка таблицы -->
                <div class="cell-actions__inner">
                  <button type="button" class="icon-btn" title="Печать / PDF" @click="openPrint(inv.id)">
                    <Icon name="mdi:printer-outline" size="15" />
                  </button>
                  <button type="button" class="icon-btn" title="Редактировать" @click="openInvoice(inv.id)">
                    <Icon name="mdi:pencil-outline" size="15" />
                  </button>
                  <button type="button" class="icon-btn" title="Сделать копию" @click="duplicateInvoice(inv.id)">
                    <Icon name="mdi:content-duplicate" size="15" />
                  </button>
                  <button type="button" class="icon-btn icon-btn--danger" title="Удалить" @click="deleteInvoice(inv)">
                    <Icon name="mdi:trash-can-outline" size="15" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="!loading && !error && total > 0" class="inv-pager">
        <span class="inv-pager__info">Показано {{ rangeFrom }}–{{ rangeTo }} из {{ total }}</span>
        <div v-if="totalPages > 1" class="inv-pager__controls">
          <button
            type="button"
            class="crm-btn crm-btn--ghost crm-btn--sm"
            :disabled="page <= 1"
            @click="goToPage(page - 1)"
          >
            ← Назад
          </button>
          <span class="inv-pager__page">Стр. {{ page }} из {{ totalPages }}</span>
          <button
            type="button"
            class="crm-btn crm-btn--ghost crm-btn--sm"
            :disabled="page >= totalPages"
            @click="goToPage(page + 1)"
          >
            Вперёд →
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import PageTitle from '~/components/pages/Cabinet/ui/layout/PageTitle.vue'
import { useRouter } from 'vue-router'
import type { InvoiceListItemDTO, InvoiceStatus } from 'shared/types/invoices'
import { INVOICE_STATUS_LABELS, formatDateRu, formatInvoiceMoney } from 'shared/utils/invoiceFormat'
import { useApi } from '~/composables/useApi'
import { useNotifications } from '~/composables/useNotifications'

const router = useRouter()
const api = useApi()
const notifications = useNotifications()

const invoices = ref<InvoiceListItemDTO[]>([])
const objectsMap = ref<Record<number, string>>({})
const loading = ref(false)
const error = ref('')
const search = ref('')
const statusFilter = ref<'' | InvoiceStatus>('')
const yearFilter = ref('')

// Пагинация (сервер отдаёт постранично: limit + offset)
const total = ref(0)
const page = ref(1)
const pageSize = 50

const currentYear = new Date().getFullYear()
const yearOptions = computed(() => [currentYear, currentYear - 1, currentYear - 2])
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)))
const rangeFrom = computed(() => (total.value === 0 ? 0 : (page.value - 1) * pageSize + 1))
const rangeTo = computed(() => Math.min(page.value * pageSize, total.value))

const statusFilters: Array<{ value: '' | InvoiceStatus; label: string }> = [
  { value: '', label: 'Все' },
  { value: 'draft', label: 'Черновики' },
  { value: 'issued', label: 'Выставлены' },
  { value: 'sent', label: 'Отправлены' },
  { value: 'paid', label: 'Оплачены' },
  { value: 'cancelled', label: 'Отменены' },
]

let searchTimer: ReturnType<typeof setTimeout> | null = null

function onSearchInput() {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    load()
  }, 300)
}

function setStatusFilter(value: '' | InvoiceStatus) {
  statusFilter.value = value
  page.value = 1
  load()
}

function onYearChange() {
  page.value = 1
  load()
}

function goToPage(next: number) {
  const target = Math.min(Math.max(1, next), totalPages.value)
  if (target === page.value) return
  page.value = target
  load()
}

async function load(retried = false) {
  loading.value = true
  error.value = ''
  try {
    const query: Record<string, string> = {
      limit: String(pageSize),
      offset: String((page.value - 1) * pageSize),
    }
    if (statusFilter.value) query.status = statusFilter.value
    if (yearFilter.value) query.year = yearFilter.value
    if (search.value.trim()) query.q = search.value.trim()

    const res = await api.get<{ invoices: InvoiceListItemDTO[]; total?: number }>('/api/invoices', { query })
    invoices.value = res.invoices || []
    total.value = Number(res.total) || invoices.value.length

    // Страница «уехала» за пределы списка (например, удалили последние строки) —
    // переходим на последнюю страницу (один повтор, без риска зацикливания).
    if (!invoices.value.length && total.value > 0 && page.value > 1 && !retried) {
      page.value = Math.max(1, Math.ceil(total.value / pageSize))
      await load(true)
      return
    }
  } catch (e: any) {
    error.value = e?.data?.message || 'Не удалось загрузить список счетов'
  } finally {
    loading.value = false
  }
}

async function loadObjects() {
  try {
    const list = await api.get<any[]>('/api/objects')
    const map: Record<number, string> = {}
    for (const obj of list || []) map[Number(obj.id)] = obj.name
    objectsMap.value = map
  } catch {
    // Список объектов не критичен для отображения счетов
  }
}

function objectName(id: number | null) {
  if (!id) return '—'
  return objectsMap.value[id] || `#${id}`
}

function goCreate() {
  router.push('/cabinet/invoices/new')
}

function openInvoice(id: number) {
  router.push(`/cabinet/invoices/${id}`)
}

function openPrint(id: number) {
  window.open(`/cabinet/invoices/print/${id}`, '_blank', 'noopener')
}

async function duplicateInvoice(id: number) {
  try {
    const res = await api.post<{ invoice: { id: number } }>(`/api/invoices/${id}/duplicate`)
    notifications.success('Создана копия счёта')
    router.push(`/cabinet/invoices/${res.invoice.id}`)
  } catch (e: any) {
    notifications.error(e?.data?.message || 'Не удалось создать копию счёта')
  }
}

async function deleteInvoice(inv: InvoiceListItemDTO) {
  if (!confirm(`Удалить счёт № ${inv.number}?`)) return
  try {
    await api.delete(`/api/invoices/${inv.id}`)
    notifications.success('Счёт удалён')
    // Перезагружаем страницу списка (нужен актуальный total и добор строк)
    await load()
  } catch (e: any) {
    notifications.error(e?.data?.message || 'Не удалось удалить счёт')
  }
}

onMounted(() => {
  load()
  loadObjects()
})

onBeforeUnmount(() => {
  if (searchTimer) clearTimeout(searchTimer)
})
</script>

<style lang="scss" scoped>
.inv-page {
  display: flex;
  flex-direction: column;
  min-height: 100%;

  &__body {
    padding: 16px 24px 32px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
}

.inv-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.inv-search {
  position: relative;
  flex: 1 1 240px;
  min-width: 220px;

  &__icon {
    position: absolute;
    left: 10px;
    top: 50%;
    transform: translateY(-50%);
    color: var(--crm-text-muted);
    pointer-events: none;
  }

  .inv-input {
    padding-left: 32px;
  }
}

.inv-input {
  width: 100%;
  background: var(--crm-bg-elevated);
  border: 1px solid var(--crm-border-hover);
  border-radius: var(--crm-radius-md);
  color: var(--crm-text-primary);
  font-size: var(--crm-text-sm);
  font-family: var(--crm-font-sans);
  padding: 8px 12px;
  outline: none;
  transition: var(--crm-transition);
  color-scheme: dark;

  &::placeholder {
    color: var(--crm-text-disabled);
  }

  &:focus {
    border-color: var(--crm-accent);
    box-shadow: 0 0 0 3px var(--crm-accent-dim);
  }
}

.inv-select {
  width: auto;
  min-width: 120px;
  cursor: pointer;

  option {
    background: var(--crm-bg-elevated);
    color: var(--crm-text-primary);
  }
}

.inv-chips {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.inv-chip {
  padding: 6px 11px;
  border-radius: 999px;
  border: 1px solid var(--crm-border-hover);
  background: var(--crm-bg-elevated);
  color: var(--crm-text-secondary);
  font-size: var(--crm-text-xs);
  font-weight: 600;
  cursor: pointer;
  transition: var(--crm-transition);

  &:hover {
    color: var(--crm-text-primary);
    background: var(--crm-bg-overlay);
  }

  &--active {
    background: var(--crm-accent-dim);
    border-color: var(--crm-accent-border);
    color: var(--crm-accent);
  }
}

.inv-state {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 36px 16px;
  color: var(--crm-text-muted);
  font-size: var(--crm-text-sm);
  background: var(--crm-bg-surface);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-lg);

  &--error {
    color: var(--crm-danger);
  }
}

.inv-spinner {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 2px solid var(--crm-border-hover);
  border-top-color: var(--crm-accent);
  animation: inv-spin 0.8s linear infinite;
}

@keyframes inv-spin {
  to { transform: rotate(360deg); }
}

.inv-table-wrap {
  background: var(--crm-bg-surface);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-lg);
  overflow-x: auto;
}

.inv-table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--crm-text-sm);

  th {
    padding: 9px 14px;
    background: var(--crm-bg-elevated);
    font-size: var(--crm-text-xs);
    font-weight: 600;
    color: var(--crm-text-muted);
    text-transform: uppercase;
    letter-spacing: 0.05em;
    text-align: left;
    white-space: nowrap;
    border-bottom: 1px solid var(--crm-border);
  }

  td {
    padding: 10px 14px;
    border-bottom: 1px solid var(--crm-border);
    color: var(--crm-text-secondary);
    vertical-align: middle;
  }

  tr:last-child td {
    border-bottom: none;
  }
}

.inv-row {
  cursor: pointer;

  &:hover td {
    background: var(--crm-bg-elevated);
  }
}

.cell-number {
  font-weight: 600;
  color: var(--crm-text-primary);
  white-space: nowrap;
}

.cell-date {
  white-space: nowrap;
}

// ⚠️ На <td> нельзя задавать display: flex — ячейка перестаёт быть table-cell,
// браузер оборачивает её в анонимную ячейку и сетка таблицы «плывёт»
// (колонки и строки разной высоты). Строим колонку через block-потомков.
.cell-buyer {
  &__name {
    display: block;
    color: var(--crm-text-primary);
    font-weight: 500;
  }

  &__inn {
    display: block;
    margin-top: 2px;
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
  }
}

.cell-amount {
  font-weight: 700;
  color: var(--crm-text-primary);
  white-space: nowrap;
}

.cell-object {
  max-width: 220px;
  color: var(--crm-text-muted);

  // Обрезка с многоточием — на block-элементе внутри ячейки (на самой <td>
  // text-overflow работает нестабильно и ломает расчёт ширины колонки).
  &__link {
    display: block;
    max-width: 220px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--crm-accent);
    text-decoration: none;
    transition: var(--crm-transition);

    &:hover {
      text-decoration: underline;
    }
  }
}

.cell-actions {
  width: 1%; // колонка всегда сжимается до ширины кнопок
  white-space: nowrap;

  &__inner {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 4px;
  }
}

.inv-status {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: var(--crm-radius-sm);
  font-size: var(--crm-text-xs);
  font-weight: 600;
  white-space: nowrap;

  &--draft {
    background: var(--crm-bg-overlay);
    color: var(--crm-text-secondary);
  }

  &--issued {
    background: var(--crm-warning-dim);
    color: var(--crm-warning);
  }

  &--sent {
    background: var(--crm-accent-dim);
    color: var(--crm-accent);
  }

  &--paid {
    background: var(--crm-success-dim);
    color: var(--crm-success);
  }

  &--cancelled {
    background: var(--crm-danger-dim);
    color: var(--crm-danger);
  }
}

.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  background: transparent;
  border: 1px solid transparent;
  border-radius: var(--crm-radius-sm);
  color: var(--crm-text-muted);
  cursor: pointer;
  transition: var(--crm-transition);

  &:hover {
    background: var(--crm-bg-overlay);
    border-color: var(--crm-border-hover);
    color: var(--crm-text-primary);
  }

  &--danger:hover {
    background: var(--crm-danger-dim);
    color: var(--crm-danger);
  }
}

.inv-pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  font-size: var(--crm-text-xs);
  color: var(--crm-text-muted);

  &__controls {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  &__page {
    font-weight: 600;
    color: var(--crm-text-secondary);
    white-space: nowrap;
  }
}
</style>

