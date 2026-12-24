<!-- app/components/pages/Cabinet/Objects/Subcontractors.vue -->
<template>
  <div class="subcontractors">
    <div class="docs-card">
      <div class="docs-card__header">
        <div class="docs-card__title">
          <Icon name="mdi:handshake-outline" size="16" />
          Подрядчики
          <span v-if="items.length" class="docs-card__count">{{ items.length }}</span>
        </div>
      </div>

      <!-- «Поле» добавления подрядчика: клик → модалка выбора подрядчика и договора -->
      <button
        v-if="canEdit"
        type="button"
        class="subcontractors__add"
        @click="openModal()"
      >
        <Icon name="mdi:plus-circle-outline" size="18" />
        <span>Добавить подрядчика</span>
      </button>

      <!-- Ошибка загрузки -->
      <div v-if="loadError" class="subcontractors__error" role="alert">
        <Icon name="mdi:alert-circle-outline" size="16" />
        <span>{{ loadError }}</span>
        <button class="crm-btn crm-btn--ghost crm-btn--sm" type="button" @click="fetchItems">
          <Icon name="mdi:refresh" size="14" /> Повторить
        </button>
      </div>

      <!-- Пусто / загрузка -->
      <div v-else-if="!items.length" class="docs-card__empty">
        <Icon name="mdi:handshake-outline" size="28" />
        <span>{{ loading ? 'Загрузка...' : 'Подрядчики на объект ещё не добавлены' }}</span>
      </div>

      <!-- Таблица договоров субподряда -->
      <div v-else class="docs-table-wrap">
        <table class="docs-table">
          <thead>
            <tr>
              <th>Подрядчик</th>
              <th>№ договора</th>
              <th>Дата</th>
              <th>Сумма</th>
              <th>Статус</th>
              <th>Предмет</th>
              <th v-if="canEdit || canDelete">—</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(item, idx) in items" :key="item.id" :class="{ 'tr--alt': idx % 2 === 1 }">
              <td class="td--name">{{ item.subcontractorName || '—' }}</td>
              <td>{{ item.number || '—' }}</td>
              <td class="td--date">{{ formatMskDate(item.agreementDate) }}</td>
              <td class="td--amount">{{ item.amount ? formatCurrency(item.amount) : '—' }}</td>
              <td>
                <span :class="['status-badge', `status-badge--${item.status}`]">
                  {{ statusLabel(item.status) }}
                </span>
              </td>
              <td class="td--subject" :title="item.subject || ''">{{ item.subject || '—' }}</td>
              <td v-if="canEdit || canDelete" class="td--actions">
                <button
                  v-if="canEdit"
                  class="action-btn"
                  type="button"
                  title="Редактировать"
                  @click="openModal(item)"
                >
                  <Icon name="mdi:pencil-outline" size="14" />
                </button>
                <button
                  v-if="canDelete"
                  class="action-btn action-btn--danger"
                  type="button"
                  title="Удалить"
                  @click="confirmDelete(item)"
                >
                  <Icon name="mdi:trash-can-outline" size="14" />
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Модалка: выбор подрядчика + необязательные поля договора -->
    <PagesCabinetObjectsSubcontractAgreementModal
      v-model="isModalOpen"
      :object-id="objectId"
      :agreement="editing"
      @saved="handleSaved"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { useApi } from '~/composables/useApi'
import { usePermissions } from '~/composables/usePermissions'
import { formatMskDate } from 'shared/utils/objectDates'
import { SUBCONTRACT_AGREEMENT_STATUS_LABELS } from 'shared/utils/subcontractAgreement'

const props = defineProps<{
  objectId: number
  /** Тик realtime-обновлений от страницы объекта: изменение → перечитать список */
  refreshKey?: number
}>()

// Список договоров компонент ведёт сам: родителю нужен только сигнал
// «данные изменились», чтобы пересчитать финансы объекта.
const emit = defineEmits<{
  changed: []
}>()

const api = useApi()
const { can } = usePermissions()

const canEdit = computed(() => can('objects', 'edit'))
const canDelete = computed(() => can('objects', 'delete'))

// ── Данные ───────────────────────────────────────────────────────────
const items = ref<any[]>([])
const loading = ref(false)
const loadError = ref('')

// ── Модалка ──────────────────────────────────────────────────────────
const isModalOpen = ref(false)
const editing = ref<any | null>(null)

let loadToken = 0

async function fetchItems() {
  const token = ++loadToken
  loading.value = true
  try {
    const data = await api.get<any[]>(`/api/objects/${props.objectId}/subcontract-agreements`)
    if (token !== loadToken) return
    items.value = (Array.isArray(data) ? data : []).map((row: any) => ({
      ...row,
      amount: Number(row.amount) || 0
    }))
    loadError.value = ''
  } catch (e) {
    if (token !== loadToken) return
    console.error('[Подрядчики] Ошибка загрузки:', e)
    loadError.value = 'Не удалось загрузить подрядчиков объекта'
  } finally {
    if (token === loadToken) loading.value = false
  }
}

function openModal(item: any = null) {
  editing.value = item
  isModalOpen.value = true
}

function handleSaved() {
  fetchItems()
  emit('changed')
}

async function confirmDelete(item: any) {
  const label = item.subcontractorName ? `«${item.subcontractorName}»` : 'этот договор'
  if (!confirm(`Удалить договор субподряда ${label}?`)) return

  try {
    await api.delete(`/api/objects/subcontract-agreements/${item.id}`)
    items.value = items.value.filter(row => row.id !== item.id)
    emit('changed')
  } catch (e) {
    console.error('[Подрядчики] Ошибка удаления:', e)
    alert('Не удалось удалить договор субподряда')
  }
}

function formatCurrency(value: any) {
  return new Intl.NumberFormat('ru-RU').format(Number(value) || 0) + ' ₽'
}

function statusLabel(status: string): string {
  return (SUBCONTRACT_AGREEMENT_STATUS_LABELS as Record<string, string>)[status] || status || '—'
}

// ── Синхронизация при переключении объекта / realtime ────────────────
watch(() => props.objectId, () => fetchItems())
watch(() => props.refreshKey, () => fetchItems())

onMounted(() => fetchItems())
</script>

<style lang="scss" scoped>
.subcontractors {
  display: flex;
  flex-direction: column;

  // Плашка-«поле» добавления подрядчика
  &__add {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    margin: 14px;
    padding: 14px;
    background: transparent;
    border: 1px dashed var(--crm-border-hover);
    border-radius: var(--crm-radius-md);
    color: var(--crm-text-muted);
    font-family: var(--crm-font-sans);
    font-size: var(--crm-text-sm);
    font-weight: 500;
    cursor: pointer;
    transition: var(--crm-transition);

    &:hover {
      border-color: var(--crm-accent-border);
      background: var(--crm-accent-dim);
      color: var(--crm-accent);
    }
  }

  &__error {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 14px;
    padding: 10px 14px;
    border-radius: var(--crm-radius-md);
    background: var(--crm-danger-dim);
    border: 1px solid rgba(242, 95, 92, .3);
    color: var(--crm-danger);
    font-size: var(--crm-text-sm);

    span {
      flex: 1;
      min-width: 0;
    }
  }
}

.docs-card {
  background: var(--crm-bg-surface);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-lg);
  overflow: hidden;

  &__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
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
    background: var(--crm-bg-overlay);
    border: 1px solid var(--crm-border-hover);
    border-radius: 10px;
    color: var(--crm-text-muted);
  }

  &__empty {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 30px;
    color: var(--crm-text-muted);
    font-size: var(--crm-text-sm);
  }
}

.docs-table-wrap {
  overflow-x: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--crm-bg-overlay) transparent;
}

.docs-table {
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
    letter-spacing: .05em;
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

  tr.tr--alt td {
    background: rgba(255, 255, 255, .02);
  }

  tr:hover td {
    background: var(--crm-bg-elevated);
  }
}

.td--name {
  font-weight: 500;
  color: var(--crm-text-primary);
}

.td--date {
  white-space: nowrap;
}

.td--amount {
  font-weight: 700;
  color: var(--crm-text-primary);
  white-space: nowrap;
}

.td--subject {
  color: var(--crm-text-muted);
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.td--actions {
  white-space: nowrap;
  display: flex;
  gap: 4px;
  align-items: center;
}

.status-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: var(--crm-radius-sm);
  font-size: var(--crm-text-xs);
  font-weight: 600;
  white-space: nowrap;

  &--draft {
    background: var(--crm-bg-overlay);
    color: var(--crm-text-muted);
  }

  &--active {
    background: var(--crm-accent-dim);
    color: var(--crm-accent);
  }

  &--completed {
    background: var(--crm-success-dim);
    color: var(--crm-success);
  }

  &--cancelled {
    background: var(--crm-danger-dim);
    color: var(--crm-danger);
  }
}

.action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  background: transparent;
  border: 1px solid transparent;
  border-radius: var(--crm-radius-sm);
  color: var(--crm-text-muted);
  text-decoration: none;
  cursor: pointer;
  transition: var(--crm-transition);

  &:hover {
    background: var(--crm-bg-overlay);
    border-color: var(--crm-border-hover);
    color: var(--crm-text-primary);
  }

  &--danger:hover {
    background: var(--crm-danger-dim);
    border-color: rgba(242, 95, 92, .3);
    color: var(--crm-danger);
  }
}

.crm-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border-radius: var(--crm-radius-md);
  font-weight: 500;
  cursor: pointer;
  transition: var(--crm-transition);

  &--sm {
    padding: 6px 12px;
    font-size: var(--crm-text-sm);
  }

  &--ghost {
    background: var(--crm-bg-elevated);
    border: 1px solid var(--crm-border-hover);
    color: var(--crm-text-secondary);

    &:hover {
      background: var(--crm-bg-overlay);
      color: var(--crm-text-primary);
    }
  }
}
</style>
