<!-- app/components/pages/Cabinet/settings/permissions/Users/UserClearOverridesModal.vue -->
<template>
  <PagesCabinetSettingsPermissionsSharedConfirmModal
    :visible="visible"
    title="Сбросить индивидуальные права?"
    :message="message"
    confirm-label="Сбросить"
    variant="danger"
    :loading="loading"
    icon="mdi:account-reactivate-outline"
    @update:visible="handleVisible"
    @confirm="emit('confirm')"
  />
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  visible: boolean
  userName: string
  overridesCount?: number
  loading?: boolean
}>(), {
  overridesCount: 0,
  loading: false
})

const emit = defineEmits<{
  'update:visible': [value: boolean]
  confirm: []
}>()

const message = computed(() => {
  const countText = props.overridesCount > 0 ? ` (${props.overridesCount})` : ''
  return `Все индивидуальные права пользователя «${props.userName}»${countText} будут удалены. ` +
    'Он будет использовать только права своей роли.\n\n' +
    'Если при этом будут потеряны критичные разделы — пользователь будет отключён от системы.'
})

function handleVisible(value: boolean): void {
  emit('update:visible', value)
}
</script>
