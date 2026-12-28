<!-- app/components/Layout/Cabinet/Header/ui/boards.vue -->
<!--
  📋 Тонкое меню «Доски» в сайдбаре кабинета: только навигация по папкам досок
  (данные — из стора `boards`, тот же, что у страницы /cabinet/boards).
  Создание/переименование/удаление папок и досок — на самой странице раздела.
-->
<template>
  <div class="boards-menu">
    <div v-if="store.foldersLoading && store.folders.length === 0" class="boards-loading">
      <Icon name="mdi:loading" class="spin" size="14" />
      <span>Загрузка...</span>
    </div>

    <template v-else>
      <div v-for="group in groups" :key="group.category" class="boards-section">
        <div class="boards-section__title">
          <Icon :name="group.icon" size="14" />
          <span>{{ group.label }}</span>
        </div>

        <p v-if="group.folders.length === 0" class="boards-empty">Нет папок</p>

        <ul v-else class="folder-list">
          <li
            v-for="folder in group.folders"
            :key="folder.id"
            class="folder-item"
            :class="{ 'folder-item--active': folder.id === activeFolderId }"
            @click="goToFolder(folder)"
          >
            <Icon name="mdi:folder-outline" size="16" class="folder-item__icon" />
            <span class="folder-item__name">{{ folder.name }}</span>
            <span class="folder-item__count">{{ folder.boardsCount ?? 0 }}</span>
          </li>
        </ul>
      </div>

      <div v-if="store.folders.length === 0" class="boards-zero">
        <Icon name="mdi:folder-open-outline" size="28" />
        <p>Нет папок с досками</p>
      </div>
    </template>

    <button class="boards-all" @click="goToBoards">
      <Icon name="mdi:view-kanban-outline" size="14" />
      Все доски
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useBoardsStore } from 'stores/boards'
import type { BoardFolderCategory, BoardFolderDto } from 'shared/types/boards'

const emit = defineEmits<{ closeSidebar: [] }>()

const route = useRoute()
const router = useRouter()
const store = useBoardsStore()

const groups = computed(() => [
  {
    category: 'objects' as BoardFolderCategory,
    label: 'Доски объектов',
    icon: 'mdi:home-outline',
    folders: store.foldersOfCategory('objects')
  },
  {
    category: 'general' as BoardFolderCategory,
    label: 'Общие доски',
    icon: 'mdi:folder-outline',
    folders: store.foldersOfCategory('general')
  }
])

const activeFolderId = computed(() => {
  const id = Number(route.query.folder)
  return Number.isInteger(id) && id > 0 ? id : null
})

function goToFolder(folder: BoardFolderDto): void {
  router.push({ path: '/cabinet/boards', query: { folder: String(folder.id) } })
  emit('closeSidebar')
}

function goToBoards(): void {
  router.push('/cabinet/boards')
  emit('closeSidebar')
}

onMounted(() => {
  if (store.folders.length === 0 && !store.foldersLoading) {
    store.fetchFolders().catch(() => undefined)
  }
})
</script>

<style lang="scss" scoped>
.boards-menu {
  padding: 4px 0 10px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.boards-section {
  padding: 0 8px;

  &__title {
    display: flex;
    align-items: center;
    gap: 5px;
    padding: 6px 6px 4px;
    font-size: var(--crm-text-xs);
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--crm-text-muted);
  }
}

.folder-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.folder-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border-radius: var(--crm-radius-md);
  cursor: pointer;
  color: var(--crm-text-secondary);
  transition: var(--crm-transition);

  &__icon {
    color: var(--crm-accent);
    flex-shrink: 0;
    opacity: 0.7;
    transition: var(--crm-transition);
  }

  &__name {
    flex: 1;
    min-width: 0;
    font-size: var(--crm-text-md);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__count {
    font-size: var(--crm-text-xs);
    font-weight: 600;
    padding: 1px 6px;
    border-radius: 10px;
    background: var(--crm-bg-overlay);
    color: var(--crm-text-muted);
    flex-shrink: 0;
  }

  &:hover {
    background: var(--crm-bg-elevated);
    color: var(--crm-text-primary);

    .folder-item__icon {
      opacity: 1;
    }
  }

  &--active {
    background: var(--crm-accent-dim);
    color: var(--crm-accent);

    .folder-item__icon {
      opacity: 1;
      color: var(--crm-accent);
    }

    .folder-item__count {
      background: var(--crm-accent-dim);
      color: var(--crm-accent);
    }

    &:hover {
      background: var(--crm-accent-dim);
    }
  }
}

.boards-loading,
.boards-empty {
  padding: 8px 10px;
  font-size: var(--crm-text-sm);
  color: var(--crm-text-muted);
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
}

.boards-zero {
  padding: 16px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  color: var(--crm-text-muted);

  p {
    margin: 0;
    font-size: var(--crm-text-sm);
    color: var(--crm-text-muted);
  }
}

.boards-all {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 6px 16px 0;
  padding: 7px 10px;
  background: transparent;
  border: 1px dashed var(--crm-border-hover);
  border-radius: var(--crm-radius-md);
  color: var(--crm-text-secondary);
  font-size: var(--crm-text-sm);
  font-family: inherit;
  cursor: pointer;
  transition: var(--crm-transition);

  &:hover {
    border-color: var(--crm-accent-border);
    background: var(--crm-accent-dim);
    color: var(--crm-accent);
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
