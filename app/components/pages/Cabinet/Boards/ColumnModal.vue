<!-- app/components/pages/Cabinet/Boards/ColumnModal.vue -->
<!--
  🧱 Создание/редактирование/удаление колонки доски.
  Тип колонки (`kind`): todo — начальная, doing — в работе, done — завершающая
  (задачи в done считаются завершёнными; по этому же признаку считает дашборд).
-->
<template>
  <PagesCabinetUiModal
    :visible="visible"
    :title="column ? 'Настройки колонки' : 'Новая колонка'"
    size="sm"
    @update:visible="value => emit('update:visible', value)"
  >
    <form class="bform" @submit.prevent="submit">
      <div class="crm-field">
        <label class="crm-field__label">Название *</label>
        <input
          v-model="form.name"
          class="crm-input"
          type="text"
          placeholder="Например: В работе"
          required
        />
      </div>

      <div class="crm-field">
        <label class="crm-field__label">Тип колонки</label>
        <select v-model="form.kind" class="crm-input">
          <option value="todo">Начальная — задачи открыты</option>
          <option value="doing">В работе — задачи открыты</option>
          <option value="done">Завершающая — задачи выполнены</option>
        </select>
        <span class="crm-field__hint">
          Задачи в колонке «Завершающая» получают дату завершения и не считаются открытыми
        </span>
      </div>
    </form>

    <template #footer>
      <button
        v-if="column && canDelete"
        class="crm-btn crm-btn--danger crm-btn--sm"
        :disabled="saving"
        @click="remove"
      >
        Удалить
      </button>
      <span class="bform__spacer" />
      <button class="crm-btn crm-btn--ghost crm-btn--sm" :disabled="saving" @click="close">
        Отмена
      </button>
      <button
        class="crm-btn crm-btn--solid crm-btn--sm"
        :disabled="!canSubmit || saving"
        @click="submit"
      >
        <Icon v-if="saving" name="mdi:loading" class="spin" size="14" />
        {{ column ? 'Сохранить' : 'Создать' }}
      </button>
    </template>
  </PagesCabinetUiModal>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useBoardsStore } from 'stores/boards'
import { usePermissions } from '~/composables/usePermissions'
import { useNotifications } from '~/composables/useNotifications'
import type { BoardColumnDto, BoardColumnKind } from 'shared/types/boards'

const props = defineProps<{
  visible: boolean
  column?: BoardColumnDto | null
}>()

const emit = defineEmits<{ 'update:visible': [value: boolean] }>()

const store = useBoardsStore()
const notifications = useNotifications()
const { can } = usePermissions()
const saving = ref(false)

const canDelete = computed(() => can('boards', 'delete'))

const form = reactive({
  name: '',
  kind: 'todo' as BoardColumnKind
})

watch(
  () => props.visible,
  visible => {
    if (!visible) return
    form.name = props.column?.name ?? ''
    form.kind = props.column?.kind ?? 'todo'
  },
  { immediate: true }
)

const canSubmit = computed(() => form.name.trim().length > 0)

function close(): void {
  emit('update:visible', false)
}

async function submit(): Promise<void> {
  if (!canSubmit.value || saving.value) return
  saving.value = true
  try {
    if (props.column) {
      await store.updateColumn(props.column.id, { name: form.name.trim(), kind: form.kind })
      notifications.success('Колонка обновлена')
    } else {
      await store.createColumn({ name: form.name.trim(), kind: form.kind })
      notifications.success('Колонка создана')
    }
    close()
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось сохранить колонку')
  } finally {
    saving.value = false
  }
}

async function remove(): Promise<void> {
  if (!props.column || saving.value) return
  if (!window.confirm(`Удалить колонку «${props.column.name}»?`)) return
  saving.value = true
  try {
    await store.deleteColumn(props.column.id)
    notifications.success('Колонка удалена')
    close()
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось удалить колонку')
  } finally {
    saving.value = false
  }
}
</script>

<style lang="scss" scoped>
.bform {
  display: flex;
  flex-direction: column;
  gap: 12px;

  &__spacer {
    flex: 1;
  }
}

.spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
