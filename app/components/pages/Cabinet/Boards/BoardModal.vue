<!-- app/components/pages/Cabinet/Boards/BoardModal.vue -->
<!--
  🗂️ Создание/редактирование доски в папке.
  Для папок категории `objects` можно привязать доску к объекту
  (`boards.object_id`) — список объектов грузится только при праве objects:view.
-->
<template>
  <PagesCabinetUiModal
    :visible="visible"
    :title="board ? 'Настройки доски' : 'Новая доска'"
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
          placeholder="Например: Задачи по объекту"
          required
        />
      </div>

      <div class="crm-field">
        <label class="crm-field__label">Описание</label>
        <textarea
          v-model="form.description"
          class="crm-input"
          rows="2"
          placeholder="Необязательно"
        />
      </div>

      <div v-if="canPickObject" class="crm-field">
        <label class="crm-field__label">Объект</label>
        <select v-model="form.objectId" class="crm-input" :disabled="objectsLoading">
          <option :value="null">— Не привязана —</option>
          <option v-for="item in objects" :key="item.id" :value="item.id">
            {{ item.name }}{{ item.address ? ` — ${item.address}` : '' }}
          </option>
        </select>
        <span class="crm-field__hint">Привязка нужна, чтобы доска была видна в карточке объекта</span>
      </div>
    </form>

    <template #footer>
      <button class="crm-btn crm-btn--ghost crm-btn--sm" :disabled="saving" @click="close">
        Отмена
      </button>
      <button
        class="crm-btn crm-btn--solid crm-btn--sm"
        :disabled="!canSubmit || saving"
        @click="submit"
      >
        <Icon v-if="saving" name="mdi:loading" class="spin" size="14" />
        {{ board ? 'Сохранить' : 'Создать' }}
      </button>
    </template>
  </PagesCabinetUiModal>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useBoardsStore } from 'stores/boards'
import { useApi } from '~/composables/useApi'
import { usePermissions } from '~/composables/usePermissions'
import { useNotifications } from '~/composables/useNotifications'
import type { BoardDto, BoardFolderDto } from 'shared/types/boards'

interface ObjectOption {
  id: number
  name: string
  address?: string | null
}

const props = defineProps<{
  visible: boolean
  board?: BoardDto | null
  folder: BoardFolderDto | null
}>()

const emit = defineEmits<{ 'update:visible': [value: boolean] }>()

const store = useBoardsStore()
const notifications = useNotifications()
const { can } = usePermissions()
const saving = ref(false)

const form = reactive({
  name: '',
  description: '',
  objectId: null as number | null
})

const objects = ref<ObjectOption[]>([])
const objectsLoading = ref(false)

const canPickObject = computed(
  () => props.folder?.category === 'objects' && can('objects', 'view')
)

async function loadObjects(): Promise<void> {
  if (objects.value.length > 0 || objectsLoading.value) return
  objectsLoading.value = true
  try {
    const res = await useApi().get<ObjectOption[]>('/api/objects')
    objects.value = Array.isArray(res) ? res : []
  } catch {
    objects.value = []
  } finally {
    objectsLoading.value = false
  }
}

watch(
  () => props.visible,
  visible => {
    if (!visible) return
    form.name = props.board?.name ?? ''
    form.description = props.board?.description ?? ''
    form.objectId = props.board?.objectId ?? null
    if (canPickObject.value) loadObjects()
  },
  { immediate: true }
)

const canSubmit = computed(() => form.name.trim().length > 0)

function close(): void {
  emit('update:visible', false)
}

async function submit(): Promise<void> {
  if (!canSubmit.value || saving.value || !props.folder) return
  saving.value = true
  try {
    const payload = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      folderId: props.folder.id,
      // Привязку к объекту меняем только там, где её вообще можно выбрать
      ...(canPickObject.value ? { objectId: form.objectId } : {})
    }
    if (props.board) {
      await store.updateBoard(props.board.id, payload)
      notifications.success('Доска обновлена')
    } else {
      await store.createBoard(payload)
      notifications.success('Доска создана')
    }
    close()
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось сохранить доску')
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
