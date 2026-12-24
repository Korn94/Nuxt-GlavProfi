<!-- app/components/pages/Cabinet/Objects/EditModal.vue -->
<template>
  <PagesCabinetUiModal :visible="modelValue" title="Редактирование объекта" size="lg" closable
    @update:visible="$emit('update:modelValue', false)">
    <div class="edit-form">

      <!-- Индикатор архивного статуса -->
      <div v-if="form.status === 'canceled'" class="archive-banner">
        <Icon name="mdi:archive-outline" size="18" />
        <span>Объект архивирован (содержит финансовые операции)</span>
      </div>

      <!-- Название -->
      <div class="field">
        <label class="field__label">Название</label>
        <input v-model="form.name" type="text" class="field__input" required />
      </div>

      <!-- Адрес -->
      <div class="field">
        <label class="field__label">Адрес</label>
        <textarea v-model="form.address" class="field__input field__input--textarea" rows="2" />
      </div>

      <!-- Даты -->
      <div class="field-row">
        <div class="field">
          <label class="field__label">Дата начала</label>
          <input v-model="form.startDate" type="date" class="field__input" />
        </div>
        <div class="field">
          <label class="field__label">Плановая дата завершения</label>
          <input v-model="form.plannedEndDate" type="date" class="field__input" />
        </div>
        <div class="field">
          <label class="field__label">Фактическая дата завершения</label>
          <input v-model="form.completedDate" type="date" class="field__input" />
        </div>
      </div>

      <!-- Источник + тип договора -->
      <div class="field-row">
        <div class="field">
          <label class="field__label">Источник</label>
          <select v-model="form.source" class="field__input">
            <option value="">— Не указан —</option>
            <option value="Avito">Avito</option>
            <option value="Сарафанка">Сарафанка</option>
            <option value="Сайт">Сайт</option>
            <option value="Сайт + Директ">Сайт + Директ</option>
            <option value="Вновь обратившийся">Вновь обратившийся</option>
            <option value="Прочее">Прочее</option>
          </select>
        </div>
        <div class="field">
          <label class="field__label">Тип договора</label>
          <select v-model="form.contractType" class="field__input">
            <option value="unassigned">— Не выбрано —</option>
            <option value="none">Не нужен</option>
            <option value="edo">ЭДО</option>
            <option value="paper">Бумажный</option>
            <option value="invoice">Счёт-договор</option>
          </select>
        </div>
      </div>

      <!-- Прораб -->
      <div class="field">
        <label class="field__label">Прораб</label>
        <select v-model="form.foremanId" class="field__input">
          <option :value="null">— Не выбран —</option>
          <option v-for="f in foremans" :key="f.id" :value="f.id">{{ f.name }}</option>
        </select>
      </div>

      <!-- Комментарий -->
      <div class="field">
        <label class="field__label">Комментарий</label>
        <textarea v-model="form.comment" class="field__input field__input--textarea" rows="3" />
      </div>

    </div>

    <template #footer>
      <div class="modal-footer">

        <!-- Статусные действия слева -->
        <div class="modal-footer__actions">
          <!-- Активный -->
          <template v-if="object.status === 'active'">
            <button class="crm-btn crm-btn--warning" @click="setStatus('waiting')">
              <Icon name="mdi:clock-outline" size="14" /> В ожидание
            </button>
            <button class="crm-btn crm-btn--success" @click="confirmAction('complete')">
              <Icon name="mdi:check" size="14" /> Завершить
            </button>
            <button class="crm-btn crm-btn--danger" @click="confirmAction('cancel')">
              <Icon name="mdi:close" size="14" /> Отменить
            </button>
          </template>

          <!-- Ожидание -->
          <template v-else-if="object.status === 'waiting'">
            <button class="crm-btn crm-btn--success" @click="setStatus('active')">
              <Icon name="mdi:play" size="14" /> Возобновить
            </button>
            <button class="crm-btn crm-btn--danger" @click="confirmAction('cancel')">
              <Icon name="mdi:close" size="14" /> Отменить
            </button>
          </template>

          <!-- Завершён / Отменён / Архивирован -->
          <template v-else>
            <button class="crm-btn crm-btn--success" @click="setStatus('active')">
              <Icon name="mdi:play" size="14" /> Возобновить
            </button>
          </template>

          <button class="crm-btn crm-btn--ghost-danger" @click="confirmAction('delete')">
            <Icon name="mdi:trash-can-outline" size="14" /> Удалить
          </button>
        </div>

        <!-- Сохранить / Отмена справа -->
        <div class="modal-footer__submit">
          <button class="crm-btn crm-btn--ghost" @click="$emit('update:modelValue', false)">
            Отмена
          </button>
          <button class="crm-btn crm-btn--accent" :disabled="saving" @click="handleSubmit">
            <Icon v-if="saving" name="mdi:loading" class="spin" size="14" />
            {{ saving ? 'Сохранение...' : 'Сохранить' }}
          </button>
        </div>

      </div>
    </template>

  </PagesCabinetUiModal>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useApi } from '~/composables/useApi'
import { toMskDayKey } from 'shared/utils/objectDates'

const props = defineProps<{
  modelValue: boolean
  object: any
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  'updated': [obj: any]
  'completed': [obj: any]
  'deleted': []
}>()

const router = useRouter()
const api = useApi()
const foremans = ref<any[]>([])
const saving = ref(false)

/**
 * Форма из объекта карточки.
 * Даты приводятся к календарному дню 'YYYY-MM-DD' (МСК) — именно такой формат
 * ждёт `<input type="date">`: из API/БД приходит ISO `...T21:00:00.000Z`,
 * поэтому без нормализации поля дат выглядели пустыми.
 */
function buildForm(obj: any) {
  return {
    id: obj?.id ?? null,
    name: obj?.name ?? '',
    status: obj?.status ?? 'active',
    address: obj?.address ?? '',
    comment: obj?.comment ?? '',
    source: obj?.source ?? '',
    // В сводном режиме (?view=all) /full не отдаёт contractType — берём из договора
    contractType: obj?.contractType || obj?.contract?.type || 'unassigned',
    foremanId: obj?.foremanId ?? null,
    startDate: toMskDayKey(obj?.startDate),
    plannedEndDate: toMskDayKey(obj?.plannedEndDate),
    completedDate: toMskDayKey(obj?.completedDate)
  }
}

const form = ref<any>(buildForm(props.object))

// ── Типы ответов от API удаления ──────────────────────────────────────
interface DeleteResponse {
  message: string
  id: number
  mode: 'soft' | 'hard'
  operations?: {
    comings: number
    works: number
    expenses: number
    materials: number
  }
  deletedDocuments?: {
    contracts: number
    budgetItems: number
    acts: number
    invoices: number
  }
  deletedBoards?: number
}

// ── Синхронизация формы при изменении объекта ────────────────────────
// Пока окно закрыто (или сменился сам объект) — пересобираем форму, чтобы при
// открытии поля были заполнены. Пока окно открыто, realtime-обновления объекта
// не затирают правки пользователя.
watch(() => props.object, obj => {
  if (props.modelValue && Number(form.value.id) === Number(obj?.id)) return
  form.value = buildForm(obj)
}, { deep: true })

// ── Открытие окна: свежие данные формы + загрузка прорабов ───────────
watch(() => props.modelValue, async visible => {
  if (!visible) return
  form.value = buildForm(props.object)
  try {
    const response = await api.get<{ contractors: any[] }>('/api/contractors/foreman')
    foremans.value = response?.contractors || []
  } catch (e) {
    console.error('[EditModal] Ошибка загрузки прорабов:', e)
  }
})

// ── Сохранение ───────────────────────────────────────────────────────
async function handleSubmit() {
  saving.value = true
  try {
    // Только редактируемые поля: даты — календарным днём 'YYYY-MM-DD'
    // (пусто → null), сервер сам приведёт их к DATETIME.
    const payload = {
      name: form.value.name,
      address: form.value.address || null,
      startDate: form.value.startDate || null,
      plannedEndDate: form.value.plannedEndDate || null,
      completedDate: form.value.completedDate || null,
      source: form.value.source || null,
      contractType: form.value.contractType || 'unassigned',
      comment: form.value.comment || null,
      foremanId: form.value.foremanId ?? null
    }
    const updated = await api.put<any>(`/api/objects/${props.object.id}`, payload)
    emit('updated', updated)
    emit('update:modelValue', false)
  } catch (e) {
    console.error('[EditModal] Ошибка сохранения:', e)
    alert('Не удалось сохранить изменения')
  } finally {
    saving.value = false
  }
}

// ── Смена статуса ────────────────────────────────────────────────────
async function setStatus(status: string) {
  try {
    const updated = await api.put<any>(`/api/objects/${props.object.id}`, { status })
    emit('updated', updated)
    emit('completed', updated)
    emit('update:modelValue', false)
  } catch (e) {
    console.error('[EditModal] Ошибка смены статуса:', e)
    alert('Не удалось изменить статус')
  }
}

// ── Подтверждение опасных действий ───────────────────────────────────
function confirmAction(action: 'complete' | 'cancel' | 'delete') {
  const messages = {
    complete: 'Завершить объект?',
    cancel: 'Отменить объект?',
    delete: 'Удалить объект?\n\nЕсли у объекта есть финансовые операции (приходы, работы, расходы, материалы) — он будет архивирован со статусом "Отменён". Для полного удаления сначала удалите все операции вручную.',
  }
  if (!confirm(messages[action])) return

  if (action === 'complete') setStatus('completed')
  else if (action === 'cancel') setStatus('canceled')
  else deleteObject()
}

// ── Удаление объекта (с обработкой soft/hard режима) ─────────────────
async function deleteObject() {
  try {
    const result = await api.delete<DeleteResponse>(`/api/objects/${props.object.id}`)

    // ───────── SOFT DELETE: объект архивирован ─────────
    if (result?.mode === 'soft') {
      const ops = result.operations || { comings: 0, works: 0, expenses: 0, materials: 0 }
      const docs = result.deletedDocuments || { contracts: 0, budgetItems: 0, acts: 0, invoices: 0 }

      // Формируем понятное сообщение для пользователя
      const operationsList = []
      if (ops.comings > 0) operationsList.push(`приходов: ${ops.comings}`)
      if (ops.works > 0) operationsList.push(`работ: ${ops.works}`)
      if (ops.expenses > 0) operationsList.push(`расходов: ${ops.expenses}`)
      if (ops.materials > 0) operationsList.push(`материалов: ${ops.materials}`)

      const docsList = []
      if (docs.contracts > 0) docsList.push(`договоров: ${docs.contracts}`)
      if (docs.budgetItems > 0) docsList.push(`смет: ${docs.budgetItems}`)
      if (docs.acts > 0) docsList.push(`актов: ${docs.acts}`)
      if (docs.invoices > 0) docsList.push(`счетов: ${docs.invoices}`)

      alert(
        `ℹ️ Объект архивирован (статус "Отменён")\n\n` +
        `Причина: содержит финансовые операции\n` +
        `• ${operationsList.join(', ')}\n\n` +
        (docsList.length > 0 ? `Удалено документов:\n• ${docsList.join(', ')}\n\n` : '') +
        `Для полного удаления объекта сначала удалите все финансовые операции вручную.`
      )

      // Обновляем объект в UI (новый статус canceled)
      const updatedObject = { ...props.object, status: 'canceled' }
      emit('updated', updatedObject)
      emit('update:modelValue', false)

      // НЕ редиректим — объект остаётся в списке (но со статусом canceled)
      return
    }

    // ───────── HARD DELETE: объект полностью удалён ─────────
    if (result?.mode === 'hard') {
      const docs = result.deletedDocuments || { contracts: 0, budgetItems: 0, acts: 0, invoices: 0 }
      const docsList = []
      if (docs.contracts > 0) docsList.push(`договоров: ${docs.contracts}`)
      if (docs.budgetItems > 0) docsList.push(`смет: ${docs.budgetItems}`)
      if (docs.acts > 0) docsList.push(`актов: ${docs.acts}`)
      if (docs.invoices > 0) docsList.push(`счетов: ${docs.invoices}`)

      alert(
        `✅ Объект полностью удалён\n\n` +
        (docsList.length > 0 ? `Удалено документов:\n• ${docsList.join(', ')}` : 'Объект не содержал связанных документов.')
      )

      emit('deleted')
      emit('update:modelValue', false)

      // Редиректим на список объектов
      router.push('/cabinet/objects')
      return
    }

    // Fallback: если API не вернул mode (старая версия бэкенда)
    alert('Объект удалён')
    emit('deleted')
    emit('update:modelValue', false)
    router.push('/cabinet/objects')

  } catch (e: any) {
    console.error('[EditModal] Ошибка удаления:', e)
    alert(e?.data?.message || 'Не удалось удалить объект')
  }
}
</script>

<style lang="scss" scoped>
.edit-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

// ── Баннер архивного статуса ─────────────────────────────────────────
.archive-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  background: var(--crm-warning-dim, rgba(245, 166, 35, .12));
  border: 1px solid rgba(245, 166, 35, .35);
  border-radius: var(--crm-radius-md);
  color: var(--crm-warning, #f5a623);
  font-size: var(--crm-text-sm);
  font-weight: 500;
}

.field-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 5px;

  &__label {
    font-size: var(--crm-text-sm);
    font-weight: 500;
    color: var(--crm-text-secondary);
  }

  &__input {
    background: var(--crm-bg-elevated);
    border: 1px solid var(--crm-border-hover);
    border-radius: var(--crm-radius-md);
    color: var(--crm-text-primary);
    font-size: var(--crm-text-md);
    font-family: var(--crm-font-sans);
    padding: 8px 12px;
    outline: none;
    transition: var(--crm-transition);
    width: 100%;
    color-scheme: dark;

    &::placeholder {
      color: var(--crm-text-disabled);
    }

    &:focus {
      border-color: var(--crm-accent);
      box-shadow: 0 0 0 3px var(--crm-accent-dim);
    }

    &--textarea {
      resize: vertical;
      min-height: 64px;
    }

    option {
      background: var(--crm-bg-elevated);
      color: var(--crm-text-primary);
    }
  }
}

// ── Футер ───────────────────────────────────────────────────────────
.modal-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  flex-wrap: wrap;

  &__actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  &__submit {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-left: auto;
  }
}

// ── Кнопки ──────────────────────────────────────────────────────────
.crm-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 7px 12px;
  border-radius: var(--crm-radius-md);
  font-size: var(--crm-text-sm);
  font-weight: 500;
  cursor: pointer;
  transition: var(--crm-transition);
  white-space: nowrap;

  &:disabled {
    opacity: .5;
    cursor: not-allowed;
  }

  &--accent {
    background: var(--crm-accent-dim);
    border: 1px solid var(--crm-accent-border);
    color: var(--crm-accent);

    &:hover:not(:disabled) {
      background: rgba(0, 195, 245, .25);
    }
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

  &--success {
    background: var(--crm-success-dim);
    border: 1px solid rgba(61, 214, 140, .35);
    color: var(--crm-success);

    &:hover {
      background: rgba(61, 214, 140, .25);
    }
  }

  &--warning {
    background: var(--crm-warning-dim);
    border: 1px solid rgba(245, 166, 35, .35);
    color: var(--crm-warning);

    &:hover {
      background: rgba(245, 166, 35, .25);
    }
  }

  &--danger {
    background: var(--crm-danger-dim);
    border: 1px solid rgba(242, 95, 92, .35);
    color: var(--crm-danger);

    &:hover {
      background: rgba(242, 95, 92, .25);
    }
  }

  &--ghost-danger {
    background: transparent;
    border: 1px solid var(--crm-border-hover);
    color: var(--crm-text-muted);

    &:hover {
      background: var(--crm-danger-dim);
      border-color: rgba(242, 95, 92, .35);
      color: var(--crm-danger);
    }
  }
}

.spin {
  animation: spin 1s linear infinite;
  display: inline-block;
}

@keyframes spin {
  from {
    transform: rotate(0deg);
  }

  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 600px) {
  .modal-footer {
    flex-direction: column;
    align-items: stretch;

    &__actions,
    &__submit {
      width: 100%;
      justify-content: center;
    }
  }
}
</style>