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

      <!-- Ошибка загрузки организации: не выдаём её за «объект не привязан» -->
      <div v-if="groupError" class="load-error" role="alert">
        <Icon name="mdi:alert-circle-outline" size="16" />
        <span>Не удалось загрузить данные организации</span>
        <button class="crm-btn crm-btn--ghost crm-btn--sm" type="button" @click="retryLoad">
          <Icon name="mdi:refresh" size="14" /> Повторить
        </button>
      </div>

      <!-- Организация -->
      <PagesCabinetObjectsGroupCard
        v-else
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

      <!-- Ошибка загрузки данных объекта (сеть/500) — страницу не покидаем -->
      <div v-if="loadError" class="load-error" role="alert">
        <Icon name="mdi:alert-circle-outline" size="16" />
        <span>{{ loadError }}</span>
        <button class="crm-btn crm-btn--ghost crm-btn--sm" type="button" @click="retryLoad">
          <Icon name="mdi:refresh" size="14" /> Повторить
        </button>
      </div>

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
            <div v-if="canViewFinance" class="info-row">
              <Icon name="mdi:file-sign" size="16" class="info-row__icon" />
              <div class="info-row__body">
                <span class="info-row__label">Договоры</span>
                <span class="info-row__value">
                  {{ totals.contracts?.signed || 0 }} из {{ totals.contracts?.total || 0 }} подписано
                </span>
              </div>
            </div>
            <div v-if="canViewFinance" class="info-row">
              <Icon name="mdi:cash-check" size="16" class="info-row__icon" />
              <div class="info-row__body">
                <span class="info-row__label">Счета</span>
                <span class="info-row__value">
                  {{ totals.invoices?.paid || 0 }} из {{ totals.invoices?.total || 0 }} оплачено
                </span>
              </div>
            </div>
            <div v-if="canViewFinance" class="info-row">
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

        <!-- Баланс (финансы — только для финансовых ролей) -->
        <div v-if="canViewFinance" class="balance-card">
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
              <span>Остаток по смете (Смета − приходы)</span>
              <strong :class="budgetMinusIncome <= 0 ? 'text-pos' : 'text-neg'">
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
        v-if="isGroupView && canViewFinance"
        :objects="groupObjects"
        :totals="totals"
      />

      <!-- Договорённости (суммы — только для финансовых ролей) -->
      <div v-if="canViewFinance" class="agreements-block">
        <PagesCabinetObjectsGroupAgreements
          v-if="isGroupView"
          :objects="groupObjects"
          :refresh-key="realtimeTick"
          @changed="handleTabChanged"
        />
        <PagesCabinetObjectsAgreements
          v-else
          :object-id="objectId"
          :refresh-key="realtimeTick"
          @changed="handleTabChanged"
        />
      </div>

      <!-- Вкладки (Операции/Материалы/Документы/Подрядчики — финансовые разделы) -->
      <div v-if="tabs.length" class="tabs-card">
        <div class="tabs-nav" role="tablist" aria-label="Разделы объекта">
          <button
            v-for="tab in tabs"
            :key="tab.key"
            type="button"
            role="tab"
            :aria-selected="currentTab === tab.key"
            :class="['tab-btn', { 'tab-btn--active': currentTab === tab.key, 'tab-btn--muted': tab.muted }]"
            @click="setTab(tab.key)"
          >
            {{ tab.label }}
          </button>
        </div>

        <div class="tabs-content">
          <PagesCabinetObjectsOperations
            v-if="currentTab === 'operations'"
            :object-id="objectId"
            :group-mode="isGroupView"
            :refresh-key="realtimeTick"
            @changed="handleTabChanged"
          />
          <PagesCabinetObjectsMaterials
            v-else-if="currentTab === 'materials'"
            :object-id="objectId"
            :group-mode="isGroupView"
            :group-id="groupContext?.group?.id || null"
            :refresh-key="realtimeTick"
            @changed="handleTabChanged"
          />
          <PagesCabinetObjectsDocuments
            v-else-if="currentTab === 'documents'"
            :object="object"
            :object-id="objectId"
            :is-admin="isAdmin"
            :mode="isGroupView ? 'group' : 'object'"
            :documents="object.documentsByObject || []"
            :refresh-key="realtimeTick"
            @refresh="handleTabChanged"
          />
          <PagesCabinetObjectsSubcontractors
            v-else-if="currentTab === 'subcontractors'"
            :object-id="objectId"
            :refresh-key="realtimeTick"
            @changed="handleTabChanged"
          />
        </div>
      </div>

      </div>

    </div>

    <!-- Модалка редактирования -->
    <PagesCabinetObjectsEditModal v-if="isAdmin" v-model="isEditModalOpen" :object="object" @updated="handleUpdated"
      @completed="handleCompleted" />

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
import { useObjectRealtime } from '~/composables/objects/useObjectRealtime'
import { formatMskDate } from 'shared/utils/objectDates'

// ── Мета ─────────────────────────────────────────────────────────────
definePageMeta({
  layout: 'cabinet',
  middleware: [
    'auth',
    'role',
    // Права и ID проверяем ДО монтирования страницы: иначе дочерние вкладки
    // успевают уйти в API и получить 403/400 ещё до редиректа.
    (to) => {
      const permissions = usePermissions()
      if (!permissions.can('objects', 'view')) return navigateTo('/access-denied')

      const id = Number(to.params.id)
      if (!Number.isInteger(id) || id <= 0) return navigateTo('/cabinet/objects')
    }
  ]
})

// ── Route ─────────────────────────────────────────────────────────────
const route = useRoute()
const router = useRouter()
const api = useApi()
const { can, hasRole } = usePermissions()
// 💰 Финансовый контур: без финансовой роли денежные блоки/вкладки не рисуем
// (сервер их и не отдаст — см. server/utils/financeGuard.ts).
const { canViewFinance } = useFinanceAccess()
const objectId = computed(() => Number(route.params.id))

// Сводный режим запрашивается ссылкой (?view=all) — ещё до загрузки данных.
// Нужен, чтобы в этом режиме /full?view=all был единственным запросом.
const wantsAll = computed(() => route.query.view === 'all')

// ── Состояние ────────────────────────────────────────────────────────
const object = ref < any > ({
  id: null, name: 'Загрузка...', status: 'active',
  finances: { totalIncome: 0, totalWorks: 0, totalBalance: 0 },
  foreman: null, address: null, startDate: null,
  plannedEndDate: null, completedDate: null,
  source: null, comment: null, budget: [], invoices: [],
  subcontractAgreementsCount: 0
})

const currentTab = ref<TabKey>('operations')
const isEditModalOpen = ref(false)
const isSwitching = ref(false)
// Тик realtime-обновлений: передаётся во вкладки как refreshKey,
// чтобы они перечитали свои данные после изменений (своих и чужих).
const realtimeTick = ref(0)

// Ошибки загрузки: не подменяем их «пустыми» данными и показываем баннер с повтором.
const loadError = ref('')
const groupError = ref(false)

// ── Вкладки объекта (активная вкладка хранится в URL: ?tab=materials) ─
// muted: вкладка рисуется «серой» (неактивной на вид), но остаётся кликабельной.
const allTabs = [
  { key: 'operations', label: 'Операции', muted: false },
  { key: 'materials', label: 'Материалы', muted: false },
  { key: 'documents', label: 'Документы', muted: false },
  { key: 'subcontractors', label: 'Подрядчики', muted: true }
] as const

type TabKey = typeof allTabs[number]['key']

const canViewMaterials = computed(() => can('materials', 'view'))
// «Подрядчики» серые (на вид неактивные), пока на объекте нет ни одного
// договора субподряда; после добавления подрядчика вкладка становится обычной.
const hasSubcontractors = computed(() =>
  Number(object.value?.subcontractAgreementsCount || 0) > 0
)
// Вкладки объекта (Операции/Материалы/Документы/Подрядчики) — все финансовые:
// без финансовой роли не показываем ни одну (чтобы не ловить 403 и не светить
// сметы/счета/акты). «Материалы» дополнительно требуют materials.view.
const tabs = computed(() => {
  if (!canViewFinance.value) return []
  return allTabs
    .filter(tab => tab.key !== 'materials' || canViewMaterials.value)
    .map(tab => ({
      ...tab,
      muted: tab.key === 'subcontractors' ? !hasSubcontractors.value : tab.muted
    }))
})

function setTab(key: TabKey) {
  currentTab.value = key
  const query: Record<string, any> = { ...route.query }
  if (key === 'operations') delete query.tab
  else query.tab = key
  router.replace({ query })
}

// Восстанавливаем вкладку из URL (F5, «назад», прямые ссылки).
function initTabFromQuery() {
  const raw = route.query.tab
  const key = typeof raw === 'string' ? raw : ''
  currentTab.value = tabs.value.some(tab => tab.key === key) ? key as TabKey : 'operations'
}

// ── Организация ───────────────────────────────────────────────────────
const groupContext = ref<any>(null)
const isGroupEditModalOpen = ref(false)
const isGroupAttachModalOpen = ref(false)
const isCreateObjectModalOpen = ref(false)
const groupAttachMode = ref<'organization' | 'objects'>('objects')

const canEdit = computed(() => can('objects', 'edit'))
const canCreate = computed(() => can('objects', 'create'))
// Роль берём из стора (её уже загрузил auth-мидлварь) — без лишнего /api/me.
const isAdmin = computed(() => hasRole('admin'))
const groupObjects = computed<any[]>(() => groupContext.value?.objects || [])
// ID организации текущего объекта — для подписки на её realtime-комнату
// (сводный режим ?view=all и карточка организации).
const objectGroupId = computed<number | null>(() => {
  const id = Number(groupContext.value?.group?.id)
  return Number.isInteger(id) && id > 0 ? id : null
})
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
    waiting: 'Ожидание', canceled: 'Отменён'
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
// Календарный день по МСК: сервер отдаёт ISO ('2026-12-22T21:00:00.000Z' —
// это 23.12 00:00 МСК), поэтому без явной зоны у клиента не в МСК дата
// съезжала бы на день назад (см. shared/utils/objectDates).
const formatDate = (d: string) => formatMskDate(d)

const formatCurrency = (v: any) =>
  new Intl.NumberFormat('ru-RU').format(v || 0) + ' ₽'

// ── API ───────────────────────────────────────────────────────────────
// Защита от гонок: при быстром переключении объектов ответ старого запроса
// не должен перезаписывать данные нового объекта.
let loadToken = 0

/** Контекст организации: нужен для карточки организации и вкладок объектов. */
async function fetchGroupContext(token: number) {
  try {
    const data = await api.get<any>(`/api/objects/${objectId.value}/group`)
    if (token !== loadToken) return
    groupContext.value = data
    groupError.value = false
  } catch (e) {
    if (token !== loadToken) return
    console.error('[Объект] Ошибка загрузки организации:', e)
    // Не подменяем ошибку состоянием «объект не привязан к организации».
    groupError.value = true
  }
}

/**
 * Данные объекта + финансы.
 * В сводном режиме сервер отдаёт ещё и контекст организации
 * (group / groupObjects / totals) — отдельный запрос /group тогда не нужен.
 */
async function fetchFullObject(token: number) {
  try {
    const options = wantsAll.value ? { params: { view: 'all' } } : undefined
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
    loadError.value = ''

    if (data.scope === 'group') {
      groupContext.value = {
        currentObjectId: objectId.value,
        group: data.group,
        objects: data.groupObjects || [],
        totals: data.totals || null,
      }
      groupError.value = false
    } else if (wantsAll.value) {
      // ?view=all у объекта без организации — сервер отдаёт данные объекта.
      groupContext.value = { currentObjectId: objectId.value, group: null, objects: [], totals: null }
      groupError.value = false
    }
  } catch (e: any) {
    if (token !== loadToken) return
    console.error('[Объект] Ошибка загрузки:', e)

    const status = e?.statusCode ?? e?.status ?? e?.response?.status
    if (status === 404) {
      // Объекта нет — уводим в список. Остальные ошибки не «выкидывают» со страницы.
      router.push('/cabinet/objects')
      return
    }
    loadError.value = 'Не удалось загрузить данные объекта'
  }
}

async function refreshObjectData() {
  const token = ++loadToken
  if (wantsAll.value) {
    // Сводный режим: /full?view=all уже содержит контекст организации.
    await fetchFullObject(token)
    return
  }
  await Promise.all([fetchGroupContext(token), fetchFullObject(token)])
}

/**
 * Пересчёт только финансов объекта (после операций, материалов, документов
 * и договорённостей). Содержимое вкладок обновляет сам компонент вкладки.
 */
async function refreshFinances() {
  const token = ++loadToken
  await fetchFullObject(token)
}

/** Повтор загрузки после ошибки. */
function retryLoad() {
  refreshObjectData()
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

/** Изменения в операциях/материалах/документах меняют только финансы объекта. */
function handleTabChanged() {
  refreshFinances()
}

// ── Realtime ──────────────────────────────────────────────────────────
// Подписка на комнаты объекта и его организации: любое изменение (своё или
// другого пользователя) → перезагрузка данных страницы + сигнал вкладкам
// (refreshKey), чтобы они перечитали свои списки.
useObjectRealtime({
  objectId,
  groupId: objectGroupId,
  onChanged: () => {
    realtimeTick.value++
    refreshObjectData()
  }
})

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

// ── Lifecycle ─────────────────────────────────────────────────────────
// Вкладку из URL восстанавливаем до первого рендера (F5, «назад», прямые ссылки).
initTabFromQuery()

onMounted(() => {
  refreshObjectData()
})

// Переключение вкладок кнопками обновляет query — синхронизируем состояние
// при навигации «назад/вперёд» и при прямом заходе по ссылке.
watch(() => route.query.tab, initTabFromQuery)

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

// ── Баннер ошибки загрузки ───────────────────────────────────────────
.load-error {
  display: flex;
  align-items: center;
  gap: 10px;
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

  .crm-btn {
    flex-shrink: 0;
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

  // «Серая» вкладка (например, «Подрядчики»): на вид неактивна, но кликабельна.
  &--muted {
    color: var(--crm-text-disabled);

    &:hover {
      color: var(--crm-text-muted);
    }

    &.tab-btn--active {
      background: var(--crm-bg-overlay);
      border-color: var(--crm-border-hover);
      color: var(--crm-text-muted);

      &:hover {
        background: var(--crm-bg-overlay);
        color: var(--crm-text-muted);
      }
    }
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