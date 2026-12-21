<!-- app/components/pages/Cabinet/settings/permissions/Roles/RoleResetModal.vue -->
<template>
  <PagesCabinetSettingsPermissionsSharedConfirmModal
    :visible="visible"
    title="Сбросить права роли?"
    :message="message"
    confirm-label="Сбросить к дефолту"
    variant="danger"
    :loading="loading"
    icon="mdi:restore"
    @update:visible="handleVisible"
    @confirm="emit('confirm')"
  />
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  visible: boolean
  roleLabel: string
  userCount?: number
  loading?: boolean
}>(), {
  userCount: 0,
  loading: false
})

const emit = defineEmits<{
  'update:visible': [value: boolean]
  confirm: []
}>()

const message = computed(() => {
  const base = `Права роли «${props.roleLabel}» будут заменены дефолтными значениями из конфигурации. Все ручные изменения будут потеряны.`
  if (props.userCount > 0) {
    return `${base}\n\nПользователи роли (${props.userCount}) будут принудительно отключены и должны будут войти заново.`
  }
  return base
})

function handleVisible(value: boolean): void {
  emit('update:visible', value)
}
</script>
