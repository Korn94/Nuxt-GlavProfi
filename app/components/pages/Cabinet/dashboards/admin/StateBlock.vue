<!-- app/components/pages/Cabinet/dashboards/admin/StateBlock.vue -->
<!-- Единый блок «ошибка / пусто» для карточек админского дашборда -->
<template>
  <div class="state-block" :class="{ 'state-block--compact': compact }">
    <Icon :name="error ? 'mdi:alert-circle-outline' : icon" size="30" />
    <p>{{ error ? 'Не удалось загрузить данные' : text }}</p>
    <button v-if="error" type="button" class="crm-btn crm-btn--ghost crm-btn--sm" @click="$emit('retry')">
      <Icon name="mdi:refresh" size="14" /> Повторить
    </button>
  </div>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  error?: boolean
  icon?: string
  text?: string
  compact?: boolean
}>(), {
  error: false,
  icon: 'mdi:tray-remove',
  text: 'Нет данных',
  compact: false
})

defineEmits<{ retry: [] }>()
</script>

<style lang="scss" scoped>
.state-block {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 36px 20px;
  color: var(--crm-text-muted);

  p {
    margin: 0;
    font-size: var(--crm-text-sm);
    text-align: center;
  }

  &--compact {
    padding: 20px 16px;
  }
}
</style>
