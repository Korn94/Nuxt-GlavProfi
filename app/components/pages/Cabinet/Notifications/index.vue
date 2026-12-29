<!-- app/components/pages/Cabinet/Notifications/index.vue -->
<!-- 🔔 Центр уведомлений (/cabinet/notifications): все уведомления + по категориям -->
<template>
  <div class="notifications-page">
    <PagesCabinetUiLayoutPageTitle
      title="Уведомления"
      icon="mdi:bell-outline"
      :subtitle="subtitle"
      :badge="unread.all > 0 ? unread.all : undefined"
    >
      <template #actions>
        <button
          type="button"
          class="crm-btn crm-btn--ghost crm-btn--sm"
          :disabled="isLoading"
          @click="refresh"
        >
          <Icon name="mdi:refresh" size="14" :class="{ 'notifications-page__spin': isLoading }" />
          {{ isLoading ? '···' : 'Обновить' }}
        </button>
        <button
          type="button"
          class="crm-btn crm-btn--ghost crm-btn--sm"
          :disabled="markingAll || scopeUnread === 0"
          @click="onMarkAllRead"
        >
          <Icon name="mdi:email-open-multiple-outline" size="14" />
          {{ markingAll ? 'Отмечаем…' : markAllLabel }}
        </button>
      </template>
    </PagesCabinetUiLayoutPageTitle>

    <div class="notifications-page__content">
      <PagesCabinetNotificationsTabs
        :active="activeCategory"
        :unread="unread"
        @update:active="onCategoryChange"
      />

      <PagesCabinetNotificationsList
        :items="items"
        :loading="isLoading"
        :loading-more="isLoadingMore"
        :error="error"
        :has-more="hasMore"
        :category="activeCategory"
        @read="onRead"
        @open="onOpen"
        @retry="refresh"
        @load-more="store.loadMore()"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useRouter } from 'vue-router'
import { useUserNotificationsStore } from 'stores/userNotifications'
import { useNotifications } from '~/composables/useNotifications'
import { NOTIFICATION_CATEGORY_META, type NotificationCategory } from 'shared/constants/notifications'
import type { NotificationDto } from 'shared/types/notifications'

const router = useRouter()
const store = useUserNotificationsStore()
const toast = useNotifications()

const { items, unread, activeCategory, isLoading, isLoadingMore, error, hasMore } = storeToRefs(store)

/** Идёт «прочитать всё» (блокирует кнопку) */
const markingAll = ref(false)

/** Непрочитанных в текущей области (все или выбранная категория) */
const scopeUnread = computed(() => {
  if (!activeCategory.value) return unread.value.all
  return unread.value.byCategory[activeCategory.value] ?? 0
})

const subtitle = computed(() => {
  if (unread.value.all > 0) return `Непрочитанных: ${unread.value.all}`
  return 'Новых уведомлений нет'
})

/** Подпись кнопки: «Прочитать все» или «Прочитать все в „Заявки“» */
const markAllLabel = computed(() => {
  if (!activeCategory.value) return 'Прочитать все'
  const label = NOTIFICATION_CATEGORY_META[activeCategory.value].label
  return `Прочитать все в «${label}»`
})

/** Перезагрузить ленту и счётчики */
async function refresh() {
  await Promise.all([
    store.fetchList(activeCategory.value),
    store.fetchUnreadCounts().catch(() => null)
  ])
}

/** Переключение вкладки-категории */
function onCategoryChange(category: NotificationCategory | null) {
  store.setCategory(category)
}

/** Отметить уведомление прочитанным (ошибку показываем тостом) */
async function markItemRead(item: NotificationDto) {
  if (item.readAt) return
  try {
    await store.markRead(item.id)
  } catch (e: any) {
    toast.error(e?.data?.statusMessage || 'Не удалось отметить уведомление прочитанным')
  }
}

/** Клик по уведомлению — «прочитано» */
async function onRead(item: NotificationDto) {
  await markItemRead(item)
}

/** Кнопка «Перейти» — прочитано + переход к событию */
async function onOpen(item: NotificationDto) {
  await markItemRead(item)
  if (item.link) router.push(item.link)
}

/** «Прочитать все» / «Прочитать все в разделе» */
async function onMarkAllRead() {
  if (markingAll.value || scopeUnread.value === 0) return

  markingAll.value = true
  try {
    await store.markAllRead(activeCategory.value)
  } catch (e: any) {
    toast.error(e?.data?.statusMessage || 'Не удалось отметить уведомления прочитанными')
  } finally {
    markingAll.value = false
  }
}

onMounted(() => {
  // Лента грузится на клиенте (в store активна последняя выбранная категория)
  store.fetchList(activeCategory.value)
})
</script>

<style lang="scss" scoped>
.notifications-page {
  display: flex;
  flex-direction: column;
  min-height: 100%;

  &__content {
    padding: 20px 24px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  &__spin {
    animation: notifications-spin 1s linear infinite;
  }
}

@keyframes notifications-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
