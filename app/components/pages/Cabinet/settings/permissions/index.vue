<!-- app/components/pages/Cabinet/settings/permissions/index.vue -->
<template>
  <div class="permissions-page">
    <!-- ============================================
         БЛОКИРОВКА: нет прав на просмотр настроек
         ============================================ -->
    <div v-if="!canAccessPage && isReady" class="access-denied">
      <div class="access-denied__icon">
        <Icon name="mdi:shield-lock-outline" size="48" />
      </div>
      <h2>Доступ запрещён</h2>
      <p>У вас нет прав для просмотра настроек системы</p>
      <NuxtLink to="/cabinet" class="btn btn-secondary">
        <Icon name="mdi:arrow-left" size="16" />
        Вернуться в кабинет
      </NuxtLink>
    </div>

    <!-- ============================================
         ОСНОВНОЕ СОДЕРЖИМОЕ
         ============================================ -->
    <template v-else-if="canAccessPage">
      <!-- Индикатор синхронизации -->
      <Transition name="fade">
        <div v-if="syncMessage" class="sync-banner">
          <Icon name="mdi:sync" size="16" class="spin" />
          <span>{{ syncMessage }}</span>
        </div>
      </Transition>

      <!-- Заголовок -->
      <header class="page-header">
        <div class="header-content">
          <div class="header-icon">
            <Icon name="mdi:shield-key" size="28" />
          </div>
          <div class="header-text">
            <h1>Матрица доступа</h1>
            <p>Права ролей и индивидуальные права пользователей</p>
          </div>
        </div>

        <div class="header-actions">
          <span v-if="syncing" class="sync-indicator">
            <Icon name="mdi:sync" size="14" class="spin" />
            Синхронизация…
          </span>
          <button
            type="button"
            class="btn btn-secondary"
            :disabled="loading || saving"
            @click="reloadAll"
          >
            <Icon name="mdi:refresh" size="16" />
            Обновить
          </button>
        </div>
      </header>

      <!-- Переключатель режима -->
      <nav class="mode-tabs">
        <button
          type="button"
          class="mode-tab"
          :class="{ 'mode-tab--active': mode === 'roles' }"
          @click="handleModeChange('roles')"
        >
          <Icon name="mdi:account-group" size="18" />
          <span>Роли</span>
          <span class="mode-tab__count">{{ roles.length }}</span>
        </button>
        <button
          type="button"
          class="mode-tab"
          :class="{ 'mode-tab--active': mode === 'users' }"
          @click="handleModeChange('users')"
        >
          <Icon name="mdi:account-cog" size="18" />
          <span>Пользователи</span>
          <span class="mode-tab__count">{{ users.length }}</span>
        </button>
      </nav>

      <!-- Данные изменились на сервере, а есть несохранённые правки -->
      <div v-if="remoteChanged" class="remote-banner">
        <Icon name="mdi:cloud-alert-outline" size="16" />
        <span>Права изменились на сервере. Ваши несохранённые правки остались локально.</span>
        <button type="button" class="btn btn-secondary btn-sm" @click="reloadAll">
          Обновить данные
        </button>
      </div>

      <!-- Лоадер первичной загрузки -->
      <div v-if="loading && !overview" class="loading-state">
        <div class="spinner"></div>
        <p>Загрузка матрицы доступа…</p>
      </div>

      <!-- Основной layout: сайдбар + матрица -->
      <div v-else class="matrix-layout">
        <!-- Сайдбар -->
        <aside class="entity-sidebar">
          <div class="entity-search">
            <Icon name="mdi:magnify" size="16" />
            <input
              v-model="entitySearch"
              type="text"
              class="entity-search__input"
              :placeholder="mode === 'roles' ? 'Поиск ролей...' : 'Поиск пользователей...'"
            >
          </div>

          <!-- Список ролей -->
          <div v-if="mode === 'roles'" class="entity-list">
            <button
              v-for="role in filteredRoles"
              :key="role.role"
              type="button"
              class="entity-item"
              :class="{ 'entity-item--active': selectedRole === role.role }"
              @click="handleSelectRole(role.role)"
            >
              <span class="entity-item__dot" :style="{ background: role.color }"></span>
              <span class="entity-item__text">
                <span class="entity-item__name">{{ role.label }}</span>
                <span class="entity-item__meta">{{ role.userCount }} чел.</span>
              </span>
              <Icon
                v-if="selectedRole === role.role"
                name="mdi:chevron-right"
                size="16"
                class="entity-item__chevron"
              />
            </button>
            <p v-if="filteredRoles.length === 0" class="entity-empty">Ничего не найдено</p>
          </div>

          <!-- Список пользователей -->
          <div v-else class="entity-list">
            <button
              v-for="user in filteredUsers"
              :key="user.id"
              type="button"
              class="entity-item"
              :class="{ 'entity-item--active': selectedUserId === user.id }"
              @click="handleSelectUser(user.id)"
            >
              <span class="entity-item__dot" :style="{ background: user.roleColor }"></span>
              <span class="entity-item__text">
                <span class="entity-item__name">{{ user.name }}</span>
                <span class="entity-item__meta">{{ user.roleLabel }} · {{ user.login }}</span>
              </span>
              <span
                v-if="user.overridesCount > 0"
                class="entity-item__badge"
                :title="`Индивидуальных разделов: ${user.overridesCount}`"
              >
                {{ user.overridesCount }}
              </span>
            </button>
            <p v-if="filteredUsers.length === 0" class="entity-empty">Ничего не найдено</p>
          </div>
        </aside>

        <!-- Панель матрицы -->
        <main class="matrix-panel">
          <!-- Режим роли -->
          <template v-if="mode === 'roles'">
            <div v-if="!currentRole" class="panel-empty">
              <Icon name="mdi:account-group-outline" size="40" />
              <p>Выберите роль слева</p>
            </div>
            <template v-else>
              <div class="panel-header">
                <div class="panel-title">
                  <span class="panel-title__dot" :style="{ background: currentRole.color }"></span>
                  <div>
                    <h2>{{ currentRole.label }}</h2>
                    <p>{{ currentRole.userCount }} чел. · <code>{{ currentRole.role }}</code></p>
                  </div>
                </div>
                <div class="panel-actions">
                  <button
                    v-if="isAdmin"
                    type="button"
                    class="btn btn-secondary btn-sm"
                    :disabled="copyingRole || saving"
                    @click="openCopyModal"
                  >
                    <Icon name="mdi:content-copy" size="14" />
                    Скопировать из роли
                  </button>
                  <button
                    v-if="isAdmin"
                    type="button"
                    class="btn btn-secondary btn-sm"
                    :disabled="resettingRole || saving"
                    @click="openResetModal"
                  >
                    <Icon name="mdi:restore" size="14" />
                    Сбросить к дефолту
                  </button>
                </div>
              </div>

              <PagesCabinetSettingsPermissionsSharedMatrixTable
                mode="role"
                :draft="roleDraft"
                :baseline="roleBaseline"
                :disabled="saving"
                @toggle="handleRoleToggle"
                @role-preset="handleRolePreset"
                @revert="handleRevert"
              />
            </template>
          </template>

          <!-- Режим пользователя -->
          <template v-else>
            <div v-if="!selectedUserId" class="panel-empty">
              <Icon name="mdi:account-search-outline" size="40" />
              <p>Выберите пользователя слева</p>
            </div>
            <div v-else-if="userLoading && !userDetail" class="loading-state loading-state--inline">
              <div class="spinner"></div>
              <p>Загрузка прав пользователя…</p>
            </div>
            <template v-else-if="userDetail">
              <div class="panel-header">
                <div class="panel-title">
                  <span class="panel-title__dot" :style="{ background: userDetail.roleColor }"></span>
                  <div>
                    <h2>{{ userDetail.userName }}</h2>
                    <p>{{ userDetail.roleLabel }} · {{ userDetail.login }}</p>
                  </div>
                </div>
                <div class="panel-actions">
                  <button
                    type="button"
                    class="btn btn-secondary btn-sm"
                    :disabled="saving || overridePagesCount === 0"
                    @click="clearOverridesModalVisible = true"
                  >
                    <Icon name="mdi:account-reactivate-outline" size="14" />
                    Сбросить индивидуальные права
                  </button>
                </div>
              </div>

              <PagesCabinetSettingsPermissionsSharedMatrixTable
                mode="user"
                :draft="userDraft"
                :baseline="userBaseline"
                :base-permissions="userDetail.basePermissions"
                :meta="userMetaDraft"
                :meta-baseline="userMetaBaseline"
                :disabled="saving"
                @toggle="handleUserToggle"
                @user-preset="handleUserPreset"
                @meta="openMetaModal"
                @revert="handleRevert"
              />
            </template>
          </template>
        </main>
      </div>

      <!-- Закреплённая панель сохранения -->
      <PagesCabinetSettingsPermissionsSharedSaveBar
        :visible="hasChanges"
        :changed-count="changedPages.length"
        :changed-pages-label="changedPagesLabel"
        :warnings="warnings"
        :saving="saving"
        @save="handleSave"
        @cancel="handleCancel"
      />

      <!-- ============================================
           МОДАЛКИ
           ============================================ -->
      <PagesCabinetSettingsPermissionsRolesRoleResetModal
        v-if="currentRole"
        v-model:visible="resetModalVisible"
        :role-label="currentRole.label"
        :user-count="currentRole.userCount"
        :loading="resettingRole"
        @confirm="handleResetRole"
      />

      <PagesCabinetSettingsPermissionsRolesRoleCopyModal
        v-model:visible="copyModalVisible"
        :target-role="currentRole ? { role: currentRole.role, label: currentRole.label } : null"
        :roles="copyRoleOptions"
        :loading="copyingRole"
        @copy="handleCopyRole"
      />

      <PagesCabinetSettingsPermissionsUsersOverrideMetaModal
        v-model:visible="metaModalVisible"
        :page-label="metaModalPageLabel"
        :meta="metaModalMeta"
        @save="handleMetaSave"
      />

      <PagesCabinetSettingsPermissionsUsersUserClearOverridesModal
        v-model:visible="clearOverridesModalVisible"
        :user-name="userDetail?.userName ?? ''"
        :overrides-count="overridePagesCount"
        :loading="saving"
        @confirm="handleClearOverrides"
      />

      <PagesCabinetSettingsPermissionsSharedConfirmModal
        :visible="!!conflict"
        title="Права уже изменены"
        :message="conflict?.message || ''"
        confirm-label="Загрузить актуальные данные"
        variant="primary"
        icon="mdi:cloud-alert-outline"
        @update:visible="handleConflictVisible"
        @confirm="handleAcceptServerState"
      />

      <PagesCabinetSettingsPermissionsSharedConfirmModal
        :visible="confirmDiscardVisible"
        title="Несохранённые изменения"
        message="У вас есть несохранённые изменения прав. Продолжить и потерять их?"
        confirm-label="Продолжить без сохранения"
        variant="danger"
        @update:visible="handleDiscardVisible"
        @confirm="confirmDiscard"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useHead } from 'nuxt/app'
import { useAuthStore } from 'stores/auth'
import { usePermissions } from '~/composables/usePermissions'
import { useNotifications } from '~/composables/useNotifications'
import { usePermissionsSocket } from './composables/usePermissionsSocket'
import {
  usePermissionMatrix,
  type PermissionMode,
  type RolePreset,
  type UserPreset
} from './composables/usePermissionMatrix'
import {
  PAGE_CATALOG,
  PAGE_LABELS,
  type PageAction,
  type PageSlug
} from 'shared/constants/permissions'
import {
  emptyNullablePagePermissions,
  isOverrideEmpty
} from 'shared/utils/permissions'
import type { OverrideMeta } from '~/composables/usePermissionsApi'

// ============================================
// SEO
// ============================================
useHead({
  title: 'Матрица доступа'
})

// ============================================
// ДОСТУП К СТРАНИЦЕ
// ============================================
const authStore = useAuthStore()
const { can, isReady } = usePermissions()
const notifications = useNotifications()

/**
 * Доступ к странице настроек прав — по праву просмотра (view).
 * Правило view: любое действие автоматически включает просмотр.
 */
const canAccessPage = computed(() => {
  if (!authStore.pages) return true
  return can('settings', 'view')
})

const isAdmin = computed(() => authStore.user?.role === 'admin')

// ============================================
// МАТРИЦА ДОСТУПА (composable)
// ============================================
const {
  loading,
  saving,
  syncing,
  userLoading,
  resettingRole,
  copyingRole,
  mode,
  overview,
  roles,
  users,
  selectedRole,
  selectedUserId,
  currentRole,
  userDetail,
  conflict,
  remoteChanged,
  roleDraft,
  roleBaseline,
  userDraft,
  userBaseline,
  userMetaBaseline,
  userMetaDraft,
  hasChanges,
  changedPages,
  warnings,
  loadOverview,
  loadUser,
  reloadAll,
  selectRole,
  selectUser,
  setMode,
  setRolePermission,
  setRolePreset,
  setUserOverride,
  setUserPreset,
  applyUserMeta,
  revertPage,
  revertAll,
  save,
  resetRole,
  copyRole,
  dismissConflict,
  acceptServerState
} = usePermissionMatrix()

// ============================================
// ПОИСК ПО СПИСКУ СЛЕВА
// ============================================
const entitySearch = ref('')

const filteredRoles = computed(() => {
  const query = entitySearch.value.trim().toLowerCase()
  if (!query) return roles.value
  return roles.value.filter(role =>
    role.label.toLowerCase().includes(query) || role.role.toLowerCase().includes(query)
  )
})

const filteredUsers = computed(() => {
  const query = entitySearch.value.trim().toLowerCase()
  if (!query) return users.value
  return users.value.filter(user =>
    user.name.toLowerCase().includes(query) ||
    user.login.toLowerCase().includes(query) ||
    user.roleLabel.toLowerCase().includes(query)
  )
})

const overridePagesCount = computed(() =>
  userDetail.value ? Object.keys(userDetail.value.overrides ?? {}).length : 0
)

const copyRoleOptions = computed(() =>
  roles.value.map(role => ({
    role: role.role,
    label: role.label,
    userCount: role.userCount
  }))
)

const changedPagesLabel = computed(() => {
  const labels = changedPages.value.map(slug => PAGE_LABELS[slug as PageSlug] ?? slug)
  if (labels.length <= 3) return labels.join(', ')
  return `${labels.slice(0, 3).join(', ')} и ещё ${labels.length - 3}`
})

// ============================================
// REAL-TIME СИНХРОНИЗАЦИЯ
// ============================================
const syncMessage = ref('')
let syncTimeout: ReturnType<typeof setTimeout> | null = null

function showSyncMessage(message: string): void {
  syncMessage.value = message
  if (syncTimeout) clearTimeout(syncTimeout)
  syncTimeout = setTimeout(() => {
    syncMessage.value = ''
  }, 3000)
}

async function refreshFromServer(): Promise<void> {
  await loadOverview({ silent: true })
  if (mode.value === 'users' && selectedUserId.value) {
    await loadUser(selectedUserId.value, { silent: true })
  }
}

usePermissionsSocket({
  onPermissionsChanged: async (data: any) => {
    showSyncMessage(`Права изменены: ${data?.reason || 'обновление применено'}`)
    try {
      await authStore.reloadPermissions()
    } catch (error) {
      console.error('[Permissions/Index] Ошибка перезагрузки прав:', error)
    }
    await refreshFromServer()
  }
})

onMounted(async () => {
  await loadOverview()
})

onUnmounted(() => {
  if (syncTimeout) clearTimeout(syncTimeout)
})

// ============================================
// ЗАЩИТА ОТ ПОТЕРИ НЕСОХРАНЁННЫХ ИЗМЕНЕНИЙ
// ============================================
const confirmDiscardVisible = ref(false)
let pendingAction: (() => void | Promise<void>) | null = null

function runOrConfirm(action: () => void | Promise<void>): void {
  if (hasChanges.value) {
    pendingAction = action
    confirmDiscardVisible.value = true
    return
  }
  action()
}

function handleDiscardVisible(value: boolean): void {
  confirmDiscardVisible.value = value
  if (!value) pendingAction = null
}

async function confirmDiscard(): Promise<void> {
  confirmDiscardVisible.value = false
  const action = pendingAction
  pendingAction = null
  revertAll()
  if (action) await action()
}

// ============================================
// ВЫБОР РОЛИ / ПОЛЬЗОВАТЕЛЯ / РЕЖИМА
// ============================================
function handleSelectRole(role: string): void {
  if (role === selectedRole.value) return
  runOrConfirm(() => selectRole(role))
}

function handleSelectUser(userId: number): void {
  if (userId === selectedUserId.value) return
  runOrConfirm(() => selectUser(userId))
}

function handleModeChange(nextMode: PermissionMode): void {
  if (nextMode === mode.value) return
  runOrConfirm(() => setMode(nextMode))
}

// ============================================
// ИЗМЕНЕНИЕ ЯЧЕЕК
// ============================================
function handleRoleToggle(pageSlug: PageSlug, action: PageAction, value: boolean | null): void {
  setRolePermission(pageSlug, action, value === true)
}

function handleRolePreset(pageSlug: PageSlug, preset: RolePreset): void {
  setRolePreset(pageSlug, preset)
}

function handleUserToggle(pageSlug: PageSlug, action: PageAction, value: boolean | null): void {
  setUserOverride(pageSlug, action, value)
}

function handleUserPreset(pageSlug: PageSlug, preset: UserPreset): void {
  setUserPreset(pageSlug, preset)
}

function handleRevert(pageSlug: PageSlug): void {
  revertPage(pageSlug)
}

// ============================================
// УСЛОВИЯ OVERRIDE (ПРИЧИНА / СРОК)
// ============================================
const metaModalVisible = ref(false)
const metaModalSlug = ref<PageSlug | null>(null)

const metaModalPageLabel = computed(() => {
  if (!metaModalSlug.value) return ''
  return PAGE_LABELS[metaModalSlug.value] ?? metaModalSlug.value
})

const metaModalMeta = computed<OverrideMeta>(() => {
  if (!metaModalSlug.value) return { reason: null, expiresAt: null }
  return userMetaDraft.value[metaModalSlug.value] ?? { reason: null, expiresAt: null }
})

function openMetaModal(pageSlug: PageSlug): void {
  metaModalSlug.value = pageSlug
  metaModalVisible.value = true
}

function handleMetaSave(meta: OverrideMeta): void {
  if (metaModalSlug.value) applyUserMeta(metaModalSlug.value, meta)
  metaModalVisible.value = false
}

// ============================================
// СБРОС / КОПИРОВАНИЕ / ОЧИСТКА
// ============================================
const resetModalVisible = ref(false)
const copyModalVisible = ref(false)
const clearOverridesModalVisible = ref(false)

function ensureNoUnsavedChanges(): boolean {
  if (!hasChanges.value) return true
  notifications.warning(
    'Сначала сохраните или отмените текущие изменения',
    'Есть несохранённые изменения'
  )
  return false
}

function openResetModal(): void {
  if (!ensureNoUnsavedChanges()) return
  resetModalVisible.value = true
}

function openCopyModal(): void {
  if (!ensureNoUnsavedChanges()) return
  copyModalVisible.value = true
}

async function handleResetRole(): Promise<void> {
  const role = currentRole.value
  if (!role) return
  const ok = await resetRole(role.role)
  if (ok) resetModalVisible.value = false
}

async function handleCopyRole(from: string): Promise<void> {
  const role = currentRole.value
  if (!role) return
  const ok = await copyRole(from, role.role)
  if (ok) copyModalVisible.value = false
}

async function handleClearOverrides(): Promise<void> {
  for (const entry of PAGE_CATALOG) {
    const draft = userDraft.value[entry.slug] ?? emptyNullablePagePermissions()
    if (!isOverrideEmpty(draft)) {
      setUserPreset(entry.slug, 'inherit')
    }
  }
  clearOverridesModalVisible.value = false
  await save()
}

// ============================================
// СОХРАНЕНИЕ / ОТМЕНА / КОНФЛИКТ
// ============================================
async function handleSave(): Promise<void> {
  await save()
}

function handleCancel(): void {
  revertAll()
}

function handleConflictVisible(value: boolean): void {
  if (!value) dismissConflict()
}

async function handleAcceptServerState(): Promise<void> {
  await acceptServerState()
  dismissConflict()
}
</script>

<style lang="scss" scoped>
.permissions-page {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  max-width: 1480px;
  margin: 0 auto;
  width: 100%;
}

// ── БЛОКИРОВКА ДОСТУПА ──────────────────────────────────
.access-denied {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  padding: 4rem 2rem;
  text-align: center;
  background: var(--crm-bg-surface);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-lg);

  &__icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 80px;
    height: 80px;
    background: var(--crm-danger-dim);
    color: var(--crm-danger);
    border-radius: 50%;
    border: 1px solid rgba(242, 95, 92, 0.2);
  }

  h2 {
    margin: 0;
    font-size: var(--crm-text-xl);
    font-weight: 600;
    color: var(--crm-text-primary);
  }

  p {
    margin: 0;
    max-width: 400px;
    font-size: var(--crm-text-md);
    color: var(--crm-text-secondary);
  }
}

// ── БАННЕР СИНХРОНИЗАЦИИ ─────────────────────────────
.sync-banner {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 1rem;
  background: var(--crm-accent-dim);
  border: 1px solid var(--crm-accent-border);
  border-radius: var(--crm-radius-md);
  font-size: var(--crm-text-sm);
  color: var(--crm-accent);
  font-weight: 500;

  svg {
    flex-shrink: 0;
  }
}

.remote-banner {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
  padding: 0.625rem 1rem;
  background: var(--crm-warning-dim);
  border: 1px solid rgba(245, 166, 35, 0.35);
  border-radius: var(--crm-radius-md);
  font-size: var(--crm-text-sm);
  color: var(--crm-warning);

  span {
    flex: 1 1 240px;
  }
}

// ── ЗАГОЛОВОК ───────────────────────────────────────────
.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
}

.header-content {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.header-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  background: var(--crm-accent-dim);
  color: var(--crm-accent);
  border-radius: var(--crm-radius-lg);
  border: 1px solid var(--crm-accent-border);
  flex-shrink: 0;
}

.header-text {
  h1 {
    margin: 0;
    font-size: var(--crm-text-xl);
    font-weight: 600;
    color: var(--crm-text-primary);
    letter-spacing: -0.01em;
  }

  p {
    margin: 0.25rem 0 0;
    font-size: var(--crm-text-sm);
    color: var(--crm-text-secondary);
  }
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.sync-indicator {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  font-size: var(--crm-text-xs);
  color: var(--crm-text-muted);
}

// ── ПЕРЕКЛЮЧАТЕЛЬ РЕЖИМА ───────────────────────────────
.mode-tabs {
  display: inline-flex;
  gap: 0.25rem;
  padding: 0.25rem;
  background: var(--crm-bg-surface);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-lg);
  align-self: flex-start;
}

.mode-tab {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.875rem;
  background: transparent;
  border: none;
  border-radius: var(--crm-radius-md);
  color: var(--crm-text-secondary);
  font-size: var(--crm-text-md);
  font-weight: 500;
  font-family: var(--crm-font-sans);
  cursor: pointer;
  transition: all var(--crm-transition);
  white-space: nowrap;

  &:hover {
    color: var(--crm-text-primary);
    background: var(--crm-bg-overlay);
  }

  &--active {
    color: var(--crm-accent);
    background: var(--crm-accent-dim);
    box-shadow: inset 0 0 0 1px var(--crm-accent-border);
  }
}

.mode-tab__count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 18px;
  padding: 0 5px;
  background: var(--crm-bg-overlay);
  color: var(--crm-text-muted);
  font-size: var(--crm-text-xs);
  font-weight: 600;
  border-radius: 9px;

  .mode-tab--active & {
    background: var(--crm-accent);
    color: #0b0d12;
  }
}

// ── ЛОУДЕР ──────────────────────────────────────────────
.loading-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  padding: 3rem 1rem;
  color: var(--crm-text-muted);
  font-size: var(--crm-text-sm);

  &--inline {
    padding: 2rem 1rem;
  }

  p {
    margin: 0;
  }
}

.spinner {
  width: 28px;
  height: 28px;
  border: 2px solid var(--crm-border-hover);
  border-top-color: var(--crm-accent);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

// ── LAYOUT ──────────────────────────────────────────────
.matrix-layout {
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  gap: 1rem;
  align-items: start;
}

// ── САЙДБАР ─────────────────────────────────────────────
.entity-sidebar {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 0.75rem;
  background: var(--crm-bg-surface);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-lg);
  min-width: 0;
}

.entity-search {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0 0.625rem;
  height: 34px;
  background: var(--crm-bg-elevated);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-md);
  color: var(--crm-text-muted);
  transition: border-color var(--crm-transition);

  &:focus-within {
    border-color: var(--crm-border-focus);
  }

  &__input {
    flex: 1;
    min-width: 0;
    background: transparent;
    border: none;
    outline: none;
    color: var(--crm-text-primary);
    font-size: var(--crm-text-sm);
    font-family: var(--crm-font-sans);

    &::placeholder {
      color: var(--crm-text-muted);
    }
  }
}

.entity-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-height: 62vh;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--crm-bg-overlay) transparent;
}

.entity-item {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  width: 100%;
  padding: 0.5rem 0.625rem;
  background: transparent;
  border: 1px solid transparent;
  border-radius: var(--crm-radius-md);
  text-align: left;
  cursor: pointer;
  transition: all var(--crm-transition);

  &:hover {
    background: var(--crm-bg-overlay);
  }

  &--active {
    background: var(--crm-accent-dim);
    border-color: var(--crm-accent-border);
  }
}

.entity-item__dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
}

.entity-item__text {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
  flex: 1;
}

.entity-item__name {
  font-size: var(--crm-text-md);
  font-weight: 500;
  color: var(--crm-text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.entity-item__meta {
  font-size: var(--crm-text-xs);
  color: var(--crm-text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.entity-item__chevron {
  color: var(--crm-accent);
  flex-shrink: 0;
}

.entity-item__badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 9px;
  background: var(--crm-warning-dim);
  color: var(--crm-warning);
  font-size: var(--crm-text-xs);
  font-weight: 600;
  flex-shrink: 0;
}

.entity-empty {
  margin: 0;
  padding: 0.75rem;
  font-size: var(--crm-text-sm);
  color: var(--crm-text-muted);
  text-align: center;
}

// ── ПАНЕЛЬ МАТРИЦЫ ──────────────────────────────────────
.matrix-panel {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1rem;
  background: var(--crm-bg-surface);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-lg);
  min-width: 0;
}

.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.panel-title {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;

  h2 {
    margin: 0;
    font-size: var(--crm-text-lg);
    font-weight: 600;
    color: var(--crm-text-primary);
  }

  p {
    margin: 0.125rem 0 0;
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
  }

  code {
    padding: 0 4px;
    background: var(--crm-bg-overlay);
    border-radius: var(--crm-radius-sm);
    font-family: var(--crm-font-mono, monospace);
    color: var(--crm-text-secondary);
  }
}

.panel-title__dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  flex-shrink: 0;
}

.panel-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.panel-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 3rem 1rem;
  color: var(--crm-text-muted);

  p {
    margin: 0;
    font-size: var(--crm-text-sm);
  }
}

// ── КНОПКИ ──────────────────────────────────────────────
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.375rem;
  padding: 0.5rem 1rem;
  font-size: var(--crm-text-sm);
  font-weight: 500;
  font-family: var(--crm-font-sans);
  border-radius: var(--crm-radius-md);
  cursor: pointer;
  transition: all var(--crm-transition);
  border: 1px solid transparent;
  white-space: nowrap;
  text-decoration: none;

  &:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  &-sm {
    padding: 0.375rem 0.625rem;
    font-size: var(--crm-text-xs);
  }
}

.btn-secondary {
  background: var(--crm-bg-overlay);
  color: var(--crm-text-primary);
  border-color: var(--crm-border);

  &:hover:not(:disabled) {
    background: var(--crm-bg-elevated);
    border-color: var(--crm-border-hover);
  }
}

// ── АНИМАЦИИ ────────────────────────────────────────────
.spin {
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.3s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

// ── АДАПТИВ ─────────────────────────────────────────────
@media (max-width: 960px) {
  .matrix-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .entity-list {
    max-height: 240px;
  }
}

@media (max-width: 640px) {
  .header-icon {
    width: 40px;
    height: 40px;

    :deep(svg) {
      width: 22px !important;
      height: 22px !important;
    }
  }

  .header-text h1 {
    font-size: 18px;
  }

  .header-actions {
    width: 100%;
    justify-content: flex-end;
  }

  .mode-tabs {
    width: 100%;
  }

  .mode-tab {
    flex: 1;
    justify-content: center;
    padding: 0.5rem;
    font-size: var(--crm-text-sm);
  }

  .matrix-panel {
    padding: 0.75rem;
  }
}
</style>
