<!-- app/pages/cabinet/objects/[id].vue -->
<template>
  <div class="object-page">

    <!-- Заголовок -->
    <PagesCabinetUiLayoutPageTitle :title="pageTitle">
      <template #actions>
        <span v-if="!isGroupView" :class="['status-badge', `status-badge--${currentStatus}`]">
          {{ statusText }}
        </span>
        <button v-if="isAdmin && !isGroupView" class="crm-btn crm-btn--ghost crm-btn--sm" :disabled="isSwitching" @click="isEditModalOpen = true">
          <Icon name="mdi:pencil-outline" size="14" />
          Редактировать
        </button>
      </template>
    </PagesCabinetUiLayoutPageTitle>

    <div class="object-page__content">

      <!-- Организация -->
      <PagesCabinetObjectsGroupCard
        :group="groupContext?.group || null"
        :objects-count="groupObjects.length"
        :can-edit="canEdit"
        :can-create="canCreate"
        @edit="openGroupEdit"
        @create="openGroupCreate"
        @attach="openGroupAttach"
        @detach="detachCurrentObject"
        @add="isCreateObjectModalOpen = true"
      />

      <!-- Вкладки объектов организации -->
      <PagesCabinetObjectsObjectTabs
        v-if="groupContext?.group && groupObjects.length"
        :objects="groupObjects"
        :current-id="objectId"
        :all-active="isGroupView"
        :can-create="canCreate"
        @add="isCreateObjectModalOpen = true"
      />

      <!-- Сменяемая часть: всё ниже вкладок объектов -->
      <div
        class="object-page__body"
        :class="{ 'object-page__body--switching': isSwitching }"
        :aria-busy="isSwitching"
      >

      <!-- Верхний ряд: инфо + баланс -->
      <div class="object-top">

        <!-- Сводка по организации -->
        <div v-if="isGroupView" class="info-card">
          <div class="info-card__header">
            <span class="info-card__title">Сводка по организации</span>
          </div>
          <div class="info-grid">
            <div class="info-row">
              <Icon name="mdi:office-building-multiple" size="16" class="info-row__icon" />
              <div class="info-row__body">
                <span class="info-row__label">Объектов</span>
                <span class="info-row__value">{{ groupObjects.length }}</span>
              </div>
            </div>
            <div class="info-row">
              <Icon name="mdi:progress-clock" size="16" class="info-row__icon" />
              <div class="info-row__body">
                <span class="info-row__label">В работе / ожидание</span>
                <span class="info-row__value">{{ groupStatusCounts.active }} / {{ groupStatusCounts.waiting }}</span>
              </div>
            </div>
            <div class="info-row">
              <Icon name="mdi:check-circle-outline" size="16" class="info-row__icon" />
              <div class="info-row__body">
                <span class="info-row__label">Завершено / отменено</span>
                <span class="info-row__value">{{ groupStatusCounts.completed }} / {{ groupStatusCounts.canceled }}</span>
              </div>
            </div>
            <div class="info-row">
              <Icon name="mdi:file-sign" size="16" class="info-row__icon" />
              <div class="info-row__body">
                <span class="info-row__label">Договоры</span>
                <span class="info-row__value">
                  {{ totals.contracts?.signed || 0 }} из {{ totals.contracts?.total || 0 }} подписано
                </span>
              </div>
            </div>
            <div class="info-row">
              <Icon name="mdi:cash-check" size="16" class="info-row__icon" />
              <div class="info-row__body">
                <span class="info-row__label">Счета</span>
                <span class="info-row__value">
                  {{ totals.invoices?.paid || 0 }} из {{ totals.invoices?.total || 0 }} оплачено
                </span>
              </div>
            </div>
            <div class="info-row">
              <Icon name="mdi:file-check-outline" size="16" class="info-row__icon" />
              <div class="info-row__body">
                <span class="info-row__label">Акты</span>
                <span class="info-row__value">
                  {{ totals.acts?.signed || 0 }} из {{ totals.acts?.total || 0 }} подписано
                </span>
              </div>
            </div>
          </div>
        </div>

        <!-- Информация об объекте -->
        <div v-else class="info-card">
          <div class="info-card__header">
            <span class="info-card__title">Информация</span>
          </div>
          <div class="info-grid">
            <div class="info-row">
              <Icon name="material-symbols:location-on" size="16" class="info-row__icon" />
              <div class="info-row__body">
                <span class="info-row__label">Адрес</span>
                <span class="info-row__value">{{ object.address || '—' }}</span>
              </div>
            </div>
            <div class="info-row">
              <Icon name="solar:database-broken" size="16" class="info-row__icon" />
              <div class="info-row__body">
                <span class="info-row__label">Источник</span>
                <span class="info-row__value">{{ object.source || '—' }}</span>
              </div>
            </div>
            <div class="info-row">
              <Icon name="solar:user-rounded-outline" size="16" class="info-row__icon" />
              <div class="info-row__body">
                <span class="info-row__label">Прораб</span>
                <span class="info-row__value">{{ object.foreman && typeof object.foreman === 'object' ? object.foreman.name : 'Не назначен' }}</span>
              </div>
            </div>
            <div class="info-row">
              <Icon name="solar:calendar-add-outline" size="16" class="info-row__icon" />
              <div class="info-row__body">
                <span class="info-row__label">Дата начала</span>
                <span class="info-row__value">{{ formatDate(object.startDate) }}</span>
              </div>
            </div>
            <div class="info-row">
              <Icon name="solar:calendar-mark-bold" size="16" class="info-row__icon" />
              <div class="info-row__body">
                <span class="info-row__label">План завершения</span>
                <span class="info-row__value">{{ formatDate(object.plannedEndDate) }}</span>
              </div>
            </div>
            <div class="info-row">
              <Icon name="solar:check-read-outline" size="16" class="info-row__icon" />
              <div class="info-row__body">
                <span class="info-row__label">Фактическая дата</span>
                <span class="info-row__value">{{ formatDate(object.completedDate) }}</span>
              </div>
            </div>
            <div v-if="object.comment" class="info-row info-row--full">
              <Icon name="solar:chat-line-outline" size="16" class="info-row__icon" />
              <div class="info-row__body">
                <span class="info-row__label">Комментарий</span>
                <pre class="info-row__pre">{{ object.comment }}</pre>
              </div>
            </div>
          </div>
        </div>

        <!-- Баланс -->
        <div class="balance-card">
          <div class="balance-card__header">
            <span class="balance-card__title">{{ isGroupView ? 'Баланс организации' : 'Баланс объекта' }}</span>
          </div>

          <!-- Итог -->
          <div class="balance-total">
            <span class="balance-total__label">Итоговый баланс</span>
            <span class="balance-total__value"
              :class="(object.finances?.totalBalance ?? 0) >= 0 ? 'text-pos' : 'text-neg'">
              {{ formatCurrency(object.finances?.totalBalance) }}
            </span>
            <span class="balance-total__desc">
              Приходы ({{ formatCurrency(object.finances?.totalIncome) }}) −
              Работы ({{ formatCurrency(object.finances?.totalWorks) }}) −
              Материалы ({{ formatCurrency(object.materialBalance) }})
            </span>
          </div>

          <!-- Метрики -->
          <div class="balance-metrics">
            <div class="bm">
              <span class="bm__label">Приходы</span>
              <span class="bm__value text-pos">{{ formatCurrency(object.finances?.totalIncome) }}</span>
            </div>
            <div class="bm">
              <span class="bm__label">Работы</span>
              <span class="bm__value text-neg">{{ formatCurrency(object.finances?.totalWorks) }}</span>
            </div>
            <div class="bm">
              <span class="bm__label">Материалы</span>
              <span class="bm__value" :class="(object.materialBalance ?? 0) >= 0 ? 'text-pos' : 'text-neg'">
                {{ formatCurrency(object.materialBalance) }}
              </span>
            </div>
          </div>

          <!-- Смета -->
          <div class="balance-budget">
            <div class="budget-row">
              <span>Смета (общая)</span>
              <strong>{{ formatCurrency(totalBudget) }}</strong>
            </div>
            <div class="budget-row">
              <span>Выполнено по смете</span>
              <strong>{{ formatCurrency(completedBudget) }}</strong>
            </div>
            <div class="budget-row">
              <span>Смета − баланс</span>
              <strong :class="budgetVsBalance >= 0 ? 'text-pos' : 'text-neg'">
                {{ formatCurrency(budgetVsBalance) }}
              </strong>
            </div>
            <div class="budget-row">
              <span>Остато по смете (Смета − приходы)</span>
              <strong :class="remainingPayment <= 0 ? 'text-pos' : 'text-neg'">
                {{ formatCurrency(budgetMinusIncome) }}
              </strong>
            </div>
            <div class="budget-row budget-row--last">
              <span>Остаток оплаты от заказчика</span>
              <strong :class="remainingPayment >= 0 ? 'text-pos' : 'text-neg'">
                {{ formatCurrency(remainingPayment) }}
              </strong>
            </div>
          </div>
        </div>

      </div>

      <!-- Разбивка по объектам организации -->
      <PagesCabinetObjectsGroupFinanceBreakdown
        v-if="isGroupView"
        :objects="groupObjects"
        :totals="totals"
      />

      <!-- Договорённости (всегда видимый блок) -->
      <div class="agreements-block">
        <PagesCabinetObjectsGroupAgreements
          v-if="isGroupView"
          :objects="groupObjects"
          @changed="refreshObjectData"
        />
        <PagesCabinetObjectsAgreements
          v-else
          :object-id="objectId"
          @changed="refreshObjectData"
        />
      </div>

      <!-- Вкладки -->
      <div class="tabs-card">
        <div class="tabs-nav">
          <button v-for="tab in tabs" :key="tab" :class="['tab-btn', { 'tab-btn--active': currentTab === tab }]"
            @click="currentTab = tab">
            {{ tab }}
          </button>
        </div>

        <div class="tabs-content">
          <PagesCabinetObjectsOperations v-if="currentTab === 'Операции'" :object-id="objectId" :operations="operations"
            :group-mode="isGroupView"
            @add-coming="handleComingAdded" @add-expense="handleExpenseAdded" @add-work="handleWorkAdded"
            @delete-work="handleWorkDeleted" @update-coming="handleComingUpdated" @update-work="handleWorkUpdated" />
          <PagesCabinetObjectsMaterials v-else-if="currentTab === 'Материалы'" :materials="materials"
            :object-id="objectId" :group-mode="isGroupView" :group-id="groupContext?.group?.id || null"
            @add="handleMaterialAdded" @update="handleMaterialUpdated" @delete="handleMaterialDeleted" />
          <PagesCabinetObjectsDocuments v-else-if="currentTab === 'Документы'" :object="object" :object-id="objectId"
            :is-admin="isAdmin" :mode="isGroupView ? 'group' : 'object'"
            :documents="object.documentsByObject || []" @refresh="refreshObjectData" />
        </div>
      </div>

      </div>

    </div>

    <!-- Модалка редактирования -->
    <PagesCabinetObjectsEditModal v-if="isAdmin" v-model="isEditModalOpen" :object="object" @updated="handleUpdated"
      @completed="handleCompleted" @deleted="handleDeleted" />

    <!-- Организация: создание/редактирование -->
    <PagesCabinetObjectsGroupEditModal
      v-model="isGroupEditModalOpen"
      :group="groupContext?.group || null"
      :attach-object-id="groupContext?.group ? null : objectId"
      @saved="handleGroupSaved"
    />

    <!-- Привязка объектов/организации -->
    <PagesCabinetObjectsGroupAttachModal
      v-model="isGroupAttachModalOpen"
      :mode="groupAttachMode"
      :group-id="groupContext?.group?.id || null"
      :object-id="objectId"
      @attached="handleGroupAttached"
    />

    <!-- Создание объекта в организации -->
    <PagesCabinetObjectsCreateObjectModal
      v-if="groupContext?.group"
      v-model="isCreateObjectModalOpen"
      :group-id="groupContext.group.id"
      :group-name="groupContext.group.name"
      @created="handleObjectCreated"
    />
  </div>
</template>

<script setup lang="ts">
import { useHead } from 'nuxt/app'
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useApi } from '~/composables/useApi'
import { usePermissions } from '~/composables/usePermissions'

// ── Мета ─────────────────────────────────────────────────────────────
definePageMeta({
  layout: 'cabinet',
  middleware: ['auth', 'role'],
  // allowedRoles: ['admin'] 
})

// ── Route ─────────────────────────────────────────────────────────────
const route = useRoute()
const router = useRouter()
const api = useApi()
const { can } = usePermissions()
const objectId = computed(() => Number(route.params.id))

if (isNaN(Number(route.params.id))) {
  router.push('/cabinet/objects')
  throw new Error('Неверный ID объекта')
}

// ── Состояние ────────────────────────────────────────────────────────
const object = ref < any > ({
  id: null, name: 'Загрузка...', status: 'active',
  finances: { totalIncome: 0, totalWorks: 0, totalBalance: 0 },
  foreman: null, address: null, startDate: null,
  plannedEndDate: null, completedDate: null,
  source: null, comment: null, budget: [], invoices: []
})

const materials = ref < any[] > ([])
const operations = ref < any[] > ([])
const currentTab = ref('Операции')
const tabs = ['Операции', 'Материалы', 'Документы']
const isAdmin = ref(false)
const isEditModalOpen = ref(false)
const isSwitching = ref(false)

// ── Организация ───────────────────────────────────────────────────────
const groupContext = ref<any>(null)
const isGroupEditModalOpen = ref(false)
const isGroupAttachModalOpen = ref(false)
const isCreateObjectModalOpen = ref(false)
const groupAttachMode = ref<'organization' | 'objects'>('objects')

const canEdit = computed(() => can('objects', 'edit'))
const canCreate = computed(() => can('objects', 'create'))
const groupObjects = computed<any[]>(() => groupContext.value?.objects || [])
const currentGroupObject = computed<any | null>(() =>
  groupObjects.value.find((obj: any) => Number(obj.id) === objectId.value) || null
)
const isGroupView = computed(() => route.query.view === 'all' && !!groupContext.value?.group)
const currentStatus = computed(() => {
  if (isGroupView.value) return object.value.status
  // Если данные текущего объекта уже загружены — берём статус из них,
  // иначе (в момент переключения) — из списка объектов организации.
  if (Number(object.value.id) === objectId.value) return object.value.status
  return currentGroupObject.value?.status || object.value.status
})
const totals = computed<any>(() => object.value.totals || groupContext.value?.totals || {})
const pageTitle = computed(() => {
  if (isGroupView.value) {
    return groupContext.value?.group?.name || object.value.name || 'Загрузка...'
  }
  // Данные текущего объекта уже загружены — используем их.
  if (Number(object.value.id) === objectId.value && object.value.name) {
    return object.value.name
  }
  // Заголовок берём из уже загруженного списка объектов организации,
  // чтобы при клике по вкладке он менялся мгновенно, не дожидаясь API.
  if (currentGroupObject.value) return currentGroupObject.value.name
  return 'Загрузка...'
})
const groupStatusCounts = computed(() => {
  const counts: Record<string, number> = { active: 0, waiting: 0, completed: 0, canceled: 0 }
  for (const obj of groupObjects.value) {
    const status = String(obj.status)
    counts[status] = (counts[status] || 0) + 1
  }
  return counts
})

// ── Computed ─────────────────────────────────────────────────────────
const statusText = computed(() => {
  const map: Record<string, string> = {
    active: 'Активный', completed: 'Завершён',
    waiting: 'Ожидание', canceled: 'Отклонён'
  }
  return map[currentStatus.value] || '—'
})

const totalBudget = computed(() =>
  (object.value.budget || []).reduce((s: number, i: any) =>
    s + (parseFloat(i.amount) || 0), 0)
)

const completedBudget = computed(() =>
  (object.value.budget || [])
    .filter((i: any) => i.workProgress === 'completed')
    .reduce((s: number, i: any) => s + (parseFloat(i.amount) || 0), 0)
)

const budgetVsBalance = computed(() =>
  totalBudget.value - (object.value.finances?.totalBalance || 0)
)

const budgetMinusIncome = computed(() =>
  totalBudget.value - (object.value.finances?.totalIncome || 0)
)

const remainingPayment = computed(() =>
  totalBudget.value - (object.value.materialBalance || 0) - (object.value.finances?.totalIncome || 0)
)

// ── Форматирование ────────────────────────────────────────────────────
const formatDate = (d: string) => {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('ru-RU')
}

const formatCurrency = (v: any) =>
  new Intl.NumberFormat('ru-RU').format(v || 0) + ' ₽'

// ── API ───────────────────────────────────────────────────────────────
// Защита от гонок: при быстром переключении объектов ответ старого запроса
// не должен перезаписывать данные нового объекта.
let loadToken = 0

async function fetchGroupContext(token: number) {
  try {
    const data = await api.get<any>(`/api/objects/${objectId.value}/group`)
    if (token !== loadToken) return
    groupContext.value = data
  } catch (e) {
    if (token !== loadToken) return
    console.error('[Объект] Ошибка загрузки организации:', e)
    groupContext.value = null
  }
}

async function fetchFullObject(token: number) {
  try {
    const options = isGroupView.value ? { params: { view: 'all' } } : undefined
    const data = await api.get<any>(`/api/objects/${objectId.value}/full`, options)
    if (token !== loadToken) return
    object.value = {
      ...data,
      finances: {
        totalIncome: Number(data.finances?.totalIncome) || 0,
        totalWorks: Number(data.finances?.totalWorks) || 0,
        totalBalance: Number(data.finances?.totalBalance) || 0,
      }
    }
  } catch (e) {
    if (token !== loadToken) return
    console.error('[Объект] Ошибка загрузки:', e)
    router.push('/cabinet/objects')
  }
}

async function fetchMaterials(token: number) {
  try {
    const params = isGroupView.value && groupContext.value?.group?.id
      ? { groupId: groupContext.value.group.id }
      : { objectId: objectId.value }
    const data = await api.get<any[]>('/api/materials', { params })
    if (token !== loadToken) return
    materials.value = (data || []).map(m => ({ ...m, amount: Number(m.amount || 0) }))
  } catch (e) {
    if (token !== loadToken) return
    console.error('[Объект] Ошибка загрузки материалов:', e)
  }
}

async function fetchOperations(token: number) {
  try {
    const options = isGroupView.value ? { params: { view: 'all' } } : undefined
    const data = await api.get<any>(`/api/objects/${objectId.value}/operations`, options)
    if (token !== loadToken) return
    operations.value = [
      ...(data.comings || []).map((op: any) => ({ ...op, type: 'coming', amount: Number(op.amount) })),
      ...(data.works || []).map((op: any) => ({ ...op, type: 'work', amount: Number(op.amount) })),
    ]
  } catch (e) {
    if (token !== loadToken) return
    console.error('[Объект] Ошибка загрузки операций:', e)
  }
}

async function refreshObjectData() {
  const token = ++loadToken
  await fetchGroupContext(token)
  if (token !== loadToken) return
  await Promise.all([
    fetchFullObject(token),
    fetchMaterials(token),
    fetchOperations(token)
  ])
}

// ── Обработчики ──────────────────────────────────────────────────────
function handleUpdated(u: any) {
  object.value = { ...object.value, ...u }
  refreshObjectData()
}
function handleCompleted(u: any) {
  object.value = { ...object.value, ...u }
  refreshObjectData()
}
function handleDeleted() { }

// ── Организация: обработчики ─────────────────────────────────────────
function openGroupEdit() {
  isGroupEditModalOpen.value = true
}

function openGroupCreate() {
  isGroupEditModalOpen.value = true
}

function openGroupAttach() {
  groupAttachMode.value = groupContext.value?.group ? 'objects' : 'organization'
  isGroupAttachModalOpen.value = true
}

function handleGroupSaved() {
  refreshObjectData()
}

function handleGroupAttached() {
  refreshObjectData()
}

function handleObjectCreated(created: any) {
  isCreateObjectModalOpen.value = false
  if (created?.id) router.push(`/cabinet/objects/${created.id}`)
  else refreshObjectData()
}

async function detachCurrentObject() {
  const group = groupContext.value?.group
  if (!group) return
  if (!confirm(`Отвязать объект «${object.value.name}» от организации «${group.name}»?`)) return

  try {
    await api.delete(`/api/object-groups/${group.id}/objects/${objectId.value}`)
    if (route.query.view === 'all') {
      await router.push(`/cabinet/objects/${objectId.value}`)
    } else {
      await refreshObjectData()
    }
  } catch (e: any) {
    alert(e?.data?.message || 'Не удалось отвязать объект')
  }
}
function handleMaterialAdded(m: any) { materials.value.push({ ...m, amount: Number(m.amount) }) }
function handleMaterialUpdated(m: any) {
  const idx = materials.value.findIndex(x => x.id === m.id)
  if (idx !== -1) materials.value.splice(idx, 1, { ...m, amount: Number(m.amount) })
}
function handleMaterialDeleted(id: number) {
  materials.value = materials.value.filter(m => m.id !== id)
}

function handleComingAdded(c: any) { operations.value.push({ ...c, type: 'coming', amount: Number(c.amount) }); refreshObjectData() }
function handleExpenseAdded(e: any) { operations.value.push({ ...e, type: 'expense', amount: Number(e.amount) }); refreshObjectData() }
function handleWorkAdded(w: any) { operations.value.push({ ...w, type: 'work', amount: Number(w.amount) }); refreshObjectData() }
function handleComingUpdated(c: any) {
  const idx = operations.value.findIndex(o => o.id === c.id && o.type === 'coming')
  if (idx !== -1) operations.value.splice(idx, 1, { ...c, type: 'coming', amount: Number(c.amount) })
  refreshObjectData()
}
function handleWorkUpdated(w: any) {
  const idx = operations.value.findIndex(o => o.id === w.id && o.type === 'work')
  if (idx !== -1) operations.value.splice(idx, 1, { ...w, type: 'work', amount: Number(w.workerAmount || w.amount) })
  refreshObjectData()
}
function handleWorkDeleted(id: number) {
  operations.value = operations.value.filter(o => o.id !== id)
  refreshObjectData()
}

// ── Lifecycle ─────────────────────────────────────────────────────────
onMounted(async () => {
  // 🔒 При прямом заходе по ссылке без права чтения объектов — доступ запрещён
  if (!can('objects', 'view')) {
    await router.push('/access-denied')
    return
  }
  try {
    const me = await api.get<any>('/api/me')
    isAdmin.value = me?.user?.role === 'admin'
  } catch { isAdmin.value = false }
  await refreshObjectData()
})

// При переключении вкладки объекта / сводного режима — перезагружаем данные.
// Страница при этом не пересоздаётся (см. page-key в layouts/cabinet.vue),
// поэтому шапка и вкладки объектов остаются на месте, а контент ниже меняется.
let switchSeq = 0

watch(
  () => [route.params.id, route.query.view],
  async () => {
    const seq = ++switchSeq
    isSwitching.value = true
    try {
      await refreshObjectData()
    } finally {
      if (seq === switchSeq) isSwitching.value = false
    }
  }
)

useHead(() => ({
  title: pageTitle.value !== 'Загрузка...' ? `CRM — ${pageTitle.value}` : 'CRM',
  meta: [{ name: 'robots', content: 'noindex, nofollow' }]
}))
</script>

<style lang="scss" scoped>
.object-page {
  display: flex;
  flex-direction: column;
  min-height: 100%;

  &__content {
    padding: 20px 24px;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  // Сменяемая часть страницы (всё ниже вкладок объектов).
  // Шапка, карточка организации и вкладки остаются вне этой обёртки.
  &__body {
    display: flex;
    flex-direction: column;
    gap: 16px;
    transition: opacity .15s ease;

    &--switching {
      opacity: .6;
      pointer-events: none;
    }
  }
}

// ── Статус-бейдж ─────────────────────────────────────────────────────
.status-badge {
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border-radius: 20px;
  font-size: var(--crm-text-xs);
  font-weight: 700;
  letter-spacing: .04em;

  &--active {
    background: var(--crm-accent-dim);
    border: 1px solid var(--crm-accent-border);
    color: var(--crm-accent);
  }

  &--completed {
    background: var(--crm-success-dim);
    border: 1px solid rgba(61, 214, 140, .3);
    color: var(--crm-success);
  }

  &--waiting {
    background: var(--crm-warning-dim);
    border: 1px solid rgba(245, 166, 35, .3);
    color: var(--crm-warning);
  }

  &--canceled {
    background: var(--crm-danger-dim);
    border: 1px solid rgba(242, 95, 92, .3);
    color: var(--crm-danger);
  }
}

// ── Верхний ряд ──────────────────────────────────────────────────────
.object-top {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;

  @media (max-width: 900px) {
    grid-template-columns: 1fr;
  }
}

// ── Карточка инфо ────────────────────────────────────────────────────
.info-card {
  background: var(--crm-bg-surface);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-lg);
  overflow: hidden;

  &__header {
    padding: 12px 16px;
    border-bottom: 1px solid var(--crm-border);
  }

  &__title {
    font-size: var(--crm-text-sm);
    font-weight: 600;
    color: var(--crm-text-muted);
    text-transform: uppercase;
    letter-spacing: .06em;
  }
}

.info-grid {
  padding: 14px 16px;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;

  @media (max-width: 600px) {
    grid-template-columns: 1fr;
  }
}

.info-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;

  &--full {
    grid-column: 1 / -1;
  }

  &__icon {
    color: var(--crm-accent);
    flex-shrink: 0;
    margin-top: 2px;
  }

  &__body {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  &__label {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
  }

  &__value {
    font-size: var(--crm-text-sm);
    font-weight: 500;
    color: var(--crm-text-primary);
  }

  &__pre {
    font-family: var(--crm-font-sans);
    font-size: var(--crm-text-sm);
    color: var(--crm-text-secondary);
    margin: 0;
    white-space: pre-wrap;
    word-break: break-word;
  }
}

// ── Карточка баланса ─────────────────────────────────────────────────
.balance-card {
  background: var(--crm-bg-surface);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-lg);
  overflow: hidden;
  display: flex;
  flex-direction: column;

  &__header {
    padding: 12px 16px;
    border-bottom: 1px solid var(--crm-border);
  }

  &__title {
    font-size: var(--crm-text-sm);
    font-weight: 600;
    color: var(--crm-text-muted);
    text-transform: uppercase;
    letter-spacing: .06em;
  }
}

.balance-total {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  border-bottom: 1px solid var(--crm-border);

  &__label {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
  }

  &__value {
    font-size: 28px;
    font-weight: 700;
    line-height: 1;
  }

  &__desc {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-disabled);
    margin-top: 2px;
  }
}

.balance-metrics {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  border-bottom: 1px solid var(--crm-border);
}

.bm {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 12px 14px;
  border-right: 1px solid var(--crm-border);

  &:last-child {
    border-right: none;
  }

  &__label {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
  }

  &__value {
    font-size: var(--crm-text-md);
    font-weight: 700;
    color: var(--crm-text-primary);
  }
}

.balance-budget {
  padding: 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.budget-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: var(--crm-text-sm);
  color: var(--crm-text-secondary);
  padding: 4px 0;
  border-bottom: 1px solid var(--crm-border);

  &:last-child {
    border-bottom: none;
  }

  &--last {
    border-top: 1px solid var(--crm-border-hover);
    margin-top: 4px;
    padding-top: 10px;
    color: var(--crm-text-primary);
    font-weight: 500;
  }

  strong {
    font-weight: 700;
    color: var(--crm-text-primary);
  }
}

// ── Вкладки ─────────────────────────────────────────────────────────
.agreements-block {
  background: var(--crm-bg-surface);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-lg);
  overflow: hidden;
  padding: 16px;
}

.tabs-card {
  background: var(--crm-bg-surface);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-lg);
  overflow: hidden;
}

.tabs-nav {
  display: flex;
  gap: 4px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--crm-border);
  background: var(--crm-bg-elevated);
  overflow-x: auto;
  scrollbar-width: none;
}

.tab-btn {
  padding: 6px 16px;
  background: transparent;
  border: 1px solid transparent;
  border-radius: var(--crm-radius-md);
  color: var(--crm-text-secondary);
  font-size: var(--crm-text-sm);
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: var(--crm-transition);

  &:hover {
    background: var(--crm-bg-overlay);
    color: var(--crm-text-primary);
  }

  &--active {
    background: var(--crm-accent-dim);
    border-color: var(--crm-accent-border);
    color: var(--crm-accent);
  }
}

.tabs-content {
  padding: 16px;
}

// ── Цвета ───────────────────────────────────────────────────────────
.text-pos {
  color: var(--crm-success) !important;
}

.text-neg {
  color: var(--crm-danger) !important;
}

// ── Кнопки ──────────────────────────────────────────────────────────
.crm-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border-radius: var(--crm-radius-md);
  font-weight: 500;
  cursor: pointer;
  transition: var(--crm-transition);

  &:disabled {
    opacity: .55;
    cursor: not-allowed;
  }

  &--sm {
    padding: 6px 12px;
    font-size: var(--crm-text-sm);
  }

  &--ghost {
    background: transparent;
    border: 1px solid var(--crm-border-hover);
    color: var(--crm-text-secondary);

    &:hover {
      background: var(--crm-bg-elevated);
      color: var(--crm-text-primary);
    }
  }
}

@media (max-width: 767.98px) {
  .object-page__content {
    padding: 16px;
  }

  .balance-metrics {
    grid-template-columns: 1fr;
  }

  .bm {
    border-right: none;
    border-bottom: 1px solid var(--crm-border);

    &:last-child {
      border-bottom: none;
    }
  }
}
</style>