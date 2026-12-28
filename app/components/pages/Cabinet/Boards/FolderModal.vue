<!-- app/components/pages/Cabinet/Boards/FolderModal.vue -->
<!--
  📁 Создание/редактирование папки досок.
  Категория: `objects` (доски объектов) / `general` (общие доски).
-->
<template>
  <PagesCabinetUiModal
    :visible="visible"
    :title="folder ? 'Настройки папки' : 'Новая папка'"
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
          placeholder="Например: Объект на Ленина"
          required
        />
      </div>

      <div class="crm-field">
        <label class="crm-field__label">Категория</label>
        <select v-model="form.category" class="crm-input">
          <option value="objects">Доски объектов</option>
          <option value="general">Общие доски</option>
        </select>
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
        {{ folder ? 'Сохранить' : 'Создать' }}
      </button>
    </template>
  </PagesCabinetUiModal>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useBoardsStore } from 'stores/boards'
import { useNotifications } from '~/composables/useNotifications'
import type { BoardFolderCategory, BoardFolderDto } from 'shared/types/boards'

const props = defineProps<{
  visible: boolean
  folder?: BoardFolderDto | null
  category: BoardFolderCategory
}>()

const emit = defineEmits<{ 'update:visible': [value: boolean] }>()

const store = useBoardsStore()
const notifications = useNotifications()
const saving = ref(false)

const form = reactive({
  name: '',
  description: '',
  category: 'general' as BoardFolderCategory
})

watch(
  () => props.visible,
  visible => {
    if (!visible) return
    form.name = props.folder?.name ?? ''
    form.description = props.folder?.description ?? ''
    form.category = props.folder?.category ?? props.category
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
    const payload = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      category: form.category
    }
    if (props.folder) {
      await store.updateFolder(props.folder.id, payload)
      notifications.success('Папка обновлена')
    } else {
      await store.createFolder(payload)
      notifications.success('Папка создана')
    }
    close()
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось сохранить папку')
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
