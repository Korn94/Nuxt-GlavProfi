// app/components/pages/Cabinet/settings/permissions/composables/usePermissionMatrix.ts
/**
 * 🧮 Composable экрана «Матрица доступа»
 *
 * Отвечает за:
 * - загрузку обзора (роли + пользователи) и детальной матрицы пользователя
 * - черновики (draft) и baseline (для dirty-подсветки)
 * - мутации ячеек с правилом view (любое действие включает просмотр)
 * - предупреждения перед сохранением (критичные отзывы, самоотзыв)
 * - пакетное сохранение через PUT /api/permissions/matrix + обработку 409
 */
import { computed, ref } from 'vue'
import { useAuthStore } from 'stores/auth'
import { useNotifications } from '~/composables/useNotifications'
import {
  copyRolePermissions,
  fetchPermissionMatrix,
  fetchPermissionMatrixUser,
  resetRolePermissions,
  savePermissionMatrix,
  type MatrixRole,
  type MatrixUserDetail,
  type MatrixUserSummary,
  type OverrideMeta,
  type PermissionMatrixOverview,
  type PermissionMatrixSavePayload
} from '~/composables/usePermissionsApi'
import {
  PAGE_CATALOG,
  PAGE_LABELS,
  PERMISSION_FLAGS,
  PERMISSION_FLAG_BY_ACTION,
  getPageCatalogEntry,
  type PageAction,
  type PageSlug
} from 'shared/constants/permissions'
import {
  emptyNullablePagePermissions,
  emptyPagePermissions,
  findCriticalRevocations,
  isOverrideEmpty,
  normalizeOverride,
  normalizePagePermissions,
  nullablePermissionsEqual,
  pagePermissionsEqual,
  resolveEffectiveMatrix,
  type NullablePagePermissions,
  type PagePermissionsOverride
} from 'shared/utils/permissions'
import type { PagePermissions } from 'shared/types/permissions'

// ============================================
// ТИПЫ
// ============================================

export type PermissionMode = 'roles' | 'users'
export type RolePreset = 'none' | 'read' | 'standard' | 'full'
export type UserPreset = 'inherit' | 'deny' | 'allow'

export interface MatrixWarning {
  type: 'self' | 'critical' | 'info'
  text: string
}

export interface MatrixConflict {
  message: string
  version: string | null
}

export interface RoleChangeDraft {
  pageSlug: PageSlug
  permissions: PagePermissions
}

export interface UserChangeDraft {
  pageSlug: PageSlug
  override: (NullablePagePermissions & {
    reason?: string | null
    expiresAt?: string | null
  }) | null
}

function pluralizeUsers(count: number): string {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) return 'пользователя'
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return 'пользователей'
  return 'пользователей'
}

// ============================================
// COMPOSABLE
// ============================================

export function usePermissionMatrix() {
  const authStore = useAuthStore()
  const notifications = useNotifications()

  // ── Состояние загрузки ────────────────────────────
  const loading = ref(false)
  const saving = ref(false)
  const syncing = ref(false)
  const userLoading = ref(false)
  const resettingRole = ref(false)
  const copyingRole = ref(false)

  // ── Данные ────────────────────────────────────────
  const mode = ref<PermissionMode>('roles')
  const overview = ref<PermissionMatrixOverview | null>(null)
  const selectedRole = ref<string | null>(null)
  const selectedUserId = ref<number | null>(null)
  const userDetail = ref<MatrixUserDetail | null>(null)
  const conflict = ref<MatrixConflict | null>(null)
  const remoteChanged = ref(false)

  // ── Черновики ─────────────────────────────────────
  const roleBaseline = ref<Record<string, PagePermissions>>({})
  const roleDraft = ref<Record<string, PagePermissions>>({})
  const userBaseline = ref<Record<string, NullablePagePermissions>>({})
  const userDraft = ref<Record<string, NullablePagePermissions>>({})
  const userMetaBaseline = ref<Record<string, OverrideMeta>>({})
  const userMetaDraft = ref<Record<string, OverrideMeta>>({})

  // ============================================
  // COMPUTED: СПИСКИ И ВЫБОР
  // ============================================

  const roles = computed<MatrixRole[]>(() => overview.value?.roles ?? [])
  const users = computed<MatrixUserSummary[]>(() => overview.value?.users ?? [])

  const currentRole = computed<MatrixRole | null>(() =>
    roles.value.find(role => role.role === selectedRole.value) ?? null
  )

  const currentUserSummary = computed<MatrixUserSummary | null>(() =>
    users.value.find(user => user.id === selectedUserId.value) ?? null
  )

  // ============================================
  // COMPUTED: ИЗМЕНЕНИЯ (DIFF)
  // ============================================

  const roleChanges = computed<RoleChangeDraft[]>(() => {
    if (!currentRole.value) return []
    const result: RoleChangeDraft[] = []
    for (const entry of PAGE_CATALOG) {
      const next = roleDraft.value[entry.slug]
      const prev = roleBaseline.value[entry.slug]
      if (!next || !prev) continue
      if (!pagePermissionsEqual(prev, next)) {
        result.push({ pageSlug: entry.slug, permissions: next })
      }
    }
    return result
  })

  const userChanges = computed<UserChangeDraft[]>(() => {
    if (!userDetail.value) return []
    const result: UserChangeDraft[] = []

    for (const entry of PAGE_CATALOG) {
      const next = userDraft.value[entry.slug] ?? emptyNullablePagePermissions()
      const prev = userBaseline.value[entry.slug] ?? emptyNullablePagePermissions()
      const metaPrev = userMetaBaseline.value[entry.slug] ?? { reason: null, expiresAt: null }
      const metaNext = userMetaDraft.value[entry.slug] ?? { reason: null, expiresAt: null }

      const flagsChanged = !nullablePermissionsEqual(prev, next)
      const metaChanged =
        (metaPrev.reason ?? null) !== (metaNext.reason ?? null) ||
        (metaPrev.expiresAt ?? null) !== (metaNext.expiresAt ?? null)

      if (!flagsChanged && !metaChanged) continue

      if (isOverrideEmpty(next)) {
        if (!isOverrideEmpty(prev)) {
          result.push({ pageSlug: entry.slug, override: null })
        }
        continue
      }

      const payload: NullablePagePermissions & { reason?: string | null; expiresAt?: string | null } = {
        ...next
      }
      if (metaChanged) {
        payload.reason = metaNext.reason
        payload.expiresAt = metaNext.expiresAt
      }
      result.push({ pageSlug: entry.slug, override: payload })
    }

    return result
  })

  const hasRoleChanges = computed(() => roleChanges.value.length > 0)
  const hasUserChanges = computed(() => userChanges.value.length > 0)

  const hasChanges = computed(() =>
    mode.value === 'roles' ? hasRoleChanges.value : hasUserChanges.value
  )

  const changedPages = computed<string[]>(() =>
    mode.value === 'roles'
      ? roleChanges.value.map(change => change.pageSlug)
      : userChanges.value.map(change => change.pageSlug)
  )
  // ============================================
  // COMPUTED: ЭФФЕКТИВНЫЕ МАТРИЦЫ И ПРЕДУПРЕЖДЕНИЯ
  // ============================================

  const roleAfterMatrix = computed<Record<string, PagePermissions>>(() => {
    const matrix: Record<string, PagePermissions> = {}
    for (const entry of PAGE_CATALOG) {
      matrix[entry.slug] = roleDraft.value[entry.slug] ?? emptyPagePermissions()
    }
    return matrix
  })

  const userEffectiveBefore = computed<Record<string, PagePermissions>>(() =>
    userDetail.value?.effectivePermissions ?? {}
  )

  const userEffectiveAfter = computed<Record<string, PagePermissions>>(() => {
    if (!userDetail.value) return {}
    return resolveEffectiveMatrix(
      userDetail.value.basePermissions,
      userDraft.value as Record<string, PagePermissionsOverride>
    )
  })

  function labelOf(slug: string): string {
    return PAGE_LABELS[slug as PageSlug] ?? slug
  }

  const warnings = computed<MatrixWarning[]>(() => {
    const list: MatrixWarning[] = []

    if (mode.value === 'roles' && currentRole.value) {
      const role = currentRole.value

      const critical = findCriticalRevocations(roleBaseline.value, roleAfterMatrix.value)
      if (critical.length > 0) {
        list.push({
          type: 'critical',
          text: `Будут отозваны все права на критичные разделы: ${critical.map(labelOf).join(', ')}. Пользователи роли будут отключены от системы.`
        })
      }

      if (
        authStore.user?.role === role.role &&
        roleDraft.value.settings &&
        !roleDraft.value.settings.canEdit
      ) {
        list.push({
          type: 'self',
          text: 'Вы отзываете право редактирования раздела «Настройки» у своей роли — сервер отклонит такое сохранение.'
        })
      }

      if (hasRoleChanges.value && role.userCount > 0) {
        list.push({
          type: 'info',
          text: `Изменения затронут ${role.userCount} ${pluralizeUsers(role.userCount)} с ролью «${role.label}».`
        })
      }

      return list
    }

    if (mode.value === 'users' && userDetail.value) {
      const critical = findCriticalRevocations(userEffectiveBefore.value, userEffectiveAfter.value)
      if (critical.length > 0) {
        list.push({
          type: 'critical',
          text: `Пользователь потеряет доступ к критичным разделам: ${critical.map(labelOf).join(', ')}. Он будет отключён от системы.`
        })
      }

      const isSelf = Number(userDetail.value.userId) === Number(authStore.user?.id)
      if (isSelf && userEffectiveAfter.value.settings && !userEffectiveAfter.value.settings.canEdit) {
        list.push({
          type: 'self',
          text: 'Вы отзываете право редактирования настроек у себя — сервер отклонит такое сохранение.'
        })
      }

      if (hasUserChanges.value) {
        list.push({
          type: 'info',
          text: `Изменения будут применены к пользователю «${userDetail.value.userName}».`
        })
      }
    }

    return list
  })

  // ============================================
  // ИНИЦИАЛИЗАЦИЯ ЧЕРНОВИКОВ
  // ============================================

  function initRoleDraft(role: MatrixRole): void {
    const baseline: Record<string, PagePermissions> = {}
    const draft: Record<string, PagePermissions> = {}
    for (const entry of PAGE_CATALOG) {
      const normalized = normalizePagePermissions(entry.slug, role.permissions?.[entry.slug] ?? null)
      baseline[entry.slug] = normalized
      draft[entry.slug] = { ...normalized }
    }
    roleBaseline.value = baseline
    roleDraft.value = draft
  }

  function initUserDraft(detail: MatrixUserDetail): void {
    const baseline: Record<string, NullablePagePermissions> = {}
    const draft: Record<string, NullablePagePermissions> = {}
    const metaBaseline: Record<string, OverrideMeta> = {}
    const metaDraft: Record<string, OverrideMeta> = {}

    for (const entry of PAGE_CATALOG) {
      const normalized = normalizeOverride(entry.slug, detail.overrides?.[entry.slug] ?? null)
      baseline[entry.slug] = normalized
      draft[entry.slug] = { ...normalized }
      const meta = detail.overrideMeta?.[entry.slug] ?? { reason: null, expiresAt: null }
      metaBaseline[entry.slug] = { ...meta }
      metaDraft[entry.slug] = { ...meta }
    }

    userBaseline.value = baseline
    userDraft.value = draft
    userMetaBaseline.value = metaBaseline
    userMetaDraft.value = metaDraft
  }

  // ============================================
  // ЗАГРУЗКА ДАННЫХ
  // ============================================

  async function loadOverview(options: { silent?: boolean; force?: boolean } = {}): Promise<void> {
    const silent = options.silent === true
    let force = options.force === true

    if (silent) syncing.value = true
    else loading.value = true

    try {
      const data = await fetchPermissionMatrix()
      overview.value = data

      if (!selectedRole.value || !data.roles.some(role => role.role === selectedRole.value)) {
        selectedRole.value = data.roles[0]?.role ?? null
        force = true
      }

      if (selectedRole.value) {
        const role = data.roles.find(item => item.role === selectedRole.value)
        if (role) {
          if (force || !hasRoleChanges.value) initRoleDraft(role)
          else remoteChanged.value = true
        }
      }

      if (selectedUserId.value && !data.users.some(user => user.id === selectedUserId.value)) {
        selectedUserId.value = null
        userDetail.value = null
      }
    } catch (error: any) {
      console.error('[PermissionsMatrix] Ошибка загрузки матрицы:', error)
      notifications.error(
        error?.data?.message || error?.statusMessage || 'Не удалось загрузить матрицу доступа',
        'Ошибка'
      )
    } finally {
      if (silent) syncing.value = false
      else loading.value = false
    }
  }

  async function loadUser(
    userId: number,
    options: { silent?: boolean; force?: boolean } = {}
  ): Promise<void> {
    const silent = options.silent === true
    const force = options.force === true

    if (!silent) userLoading.value = true

    try {
      const detail = await fetchPermissionMatrixUser(userId)
      if (selectedUserId.value !== userId) return
      userDetail.value = detail
      if (force || !hasUserChanges.value) initUserDraft(detail)
      else remoteChanged.value = true
    } catch (error: any) {
      console.error('[PermissionsMatrix] Ошибка загрузки пользователя:', error)
      notifications.error(
        error?.data?.message || error?.statusMessage || 'Не удалось загрузить права пользователя',
        'Ошибка'
      )
      const status = Number(error?.statusCode ?? error?.status)
      if (status === 404) {
        selectedUserId.value = null
        userDetail.value = null
      }
    } finally {
      if (!silent) userLoading.value = false
    }
  }

  async function reloadAll(): Promise<void> {
    remoteChanged.value = false
    conflict.value = null
    await loadOverview({ force: true })
    if (selectedUserId.value) {
      await loadUser(selectedUserId.value, { silent: true, force: true })
    }
  }

  // ============================================
  // ВЫБОР СУЩНОСТИ / РЕЖИМА
  // ============================================

  function selectRole(role: string): void {
    if (selectedRole.value === role) return
    selectedRole.value = role
    remoteChanged.value = false
    const current = roles.value.find(item => item.role === role)
    if (current) initRoleDraft(current)
  }

  async function selectUser(userId: number | null): Promise<void> {
    selectedUserId.value = userId
    userDetail.value = null
    remoteChanged.value = false
    if (userId === null) return
    await loadUser(userId)
  }

  function setMode(nextMode: PermissionMode): void {
    mode.value = nextMode
    remoteChanged.value = false
  }
  // ============================================
  // МУТАЦИИ: РОЛЬ
  // ============================================

  function setRolePermission(pageSlug: PageSlug, action: PageAction, value: boolean): void {
    const current = roleDraft.value[pageSlug] ?? emptyPagePermissions()
    const flag = PERMISSION_FLAG_BY_ACTION[action]
    let next: Partial<PagePermissions>

    if (action === 'view' && !value) {
      // Запрет просмотра = запрет всех действий раздела
      next = emptyPagePermissions()
    } else {
      next = { ...current, [flag]: value }
      // Любое действие включает просмотр
      if (value) next.canView = true
    }

    roleDraft.value = {
      ...roleDraft.value,
      [pageSlug]: normalizePagePermissions(pageSlug, next)
    }
  }

  function setRolePreset(pageSlug: PageSlug, preset: RolePreset): void {
    const entry = getPageCatalogEntry(pageSlug)
    if (!entry) return

    let next: Partial<PagePermissions>
    switch (preset) {
      case 'none':
        next = emptyPagePermissions()
        break
      case 'read':
        next = { canView: true }
        break
      case 'standard':
        next = { canView: true, canCreate: true, canEdit: true }
        break
      case 'full':
      default:
        next = { canView: true, canCreate: true, canEdit: true, canDelete: true, canSpecial: true }
        break
    }

    roleDraft.value = {
      ...roleDraft.value,
      [pageSlug]: normalizePagePermissions(pageSlug, next)
    }
  }

  // ============================================
  // МУТАЦИИ: ПОЛЬЗОВАТЕЛЬ (три-состояния)
  // ============================================

  function setUserOverride(pageSlug: PageSlug, action: PageAction, value: boolean | null): void {
    const current = userDraft.value[pageSlug] ?? emptyNullablePagePermissions()
    const flag = PERMISSION_FLAG_BY_ACTION[action]
    const next: NullablePagePermissions = { ...current }

    if (value === null) {
      next[flag] = null
    } else if (action === 'view' && value === false) {
      // «Запретить просмотр» = запретить все действия раздела
      for (const f of PERMISSION_FLAGS) next[f] = false
    } else {
      next[flag] = value
      // Разрешение действия снимает явный запрет просмотра (правило view)
      if (value && action !== 'view' && next.canView === false) {
        next.canView = null
      }
    }

    userDraft.value = {
      ...userDraft.value,
      [pageSlug]: normalizeOverride(pageSlug, next)
    }
  }

  function setUserPreset(pageSlug: PageSlug, preset: UserPreset): void {
    const entry = getPageCatalogEntry(pageSlug)
    if (!entry) return

    let next: NullablePagePermissions
    if (preset === 'inherit') {
      next = emptyNullablePagePermissions()
    } else if (preset === 'deny') {
      next = normalizeOverride(pageSlug, {
        canView: false,
        canCreate: false,
        canEdit: false,
        canDelete: false,
        canSpecial: false
      })
    } else {
      next = normalizeOverride(pageSlug, {
        canView: true,
        canCreate: true,
        canEdit: true,
        canDelete: true,
        canSpecial: true
      })
    }

    userDraft.value = { ...userDraft.value, [pageSlug]: next }
  }

  function applyUserMeta(pageSlug: PageSlug, meta: OverrideMeta): void {
    userMetaDraft.value = { ...userMetaDraft.value, [pageSlug]: { ...meta } }
  }

  // ============================================
  // ОТКАТ ИЗМЕНЕНИЙ
  // ============================================

  function revertPage(pageSlug: PageSlug): void {
    if (mode.value === 'roles') {
      const baseline = roleBaseline.value[pageSlug]
      if (!baseline) return
      roleDraft.value = { ...roleDraft.value, [pageSlug]: { ...baseline } }
      return
    }

    const baseline = userBaseline.value[pageSlug] ?? emptyNullablePagePermissions()
    const meta = userMetaBaseline.value[pageSlug] ?? { reason: null, expiresAt: null }
    userDraft.value = { ...userDraft.value, [pageSlug]: { ...baseline } }
    userMetaDraft.value = { ...userMetaDraft.value, [pageSlug]: { ...meta } }
  }

  function revertAll(): void {
    if (mode.value === 'roles') {
      const current = currentRole.value
      if (current) initRoleDraft(current)
      return
    }
    if (userDetail.value) initUserDraft(userDetail.value)
  }

  // ============================================
  // СОХРАНЕНИЕ / СБРОС / КОПИРОВАНИЕ
  // ============================================

  async function save(): Promise<boolean> {
    if (saving.value) return false
    conflict.value = null

    const hasSomething = mode.value === 'roles' ? hasRoleChanges.value : hasUserChanges.value
    if (!hasSomething) return false

    let payload: PermissionMatrixSavePayload

    if (mode.value === 'roles') {
      const role = currentRole.value
      if (!role) return false
      payload = {
        target: { type: 'role', role: role.role },
        baseVersion: role.version,
        changes: roleChanges.value
      }
    } else {
      const detail = userDetail.value
      if (!detail) return false
      payload = {
        target: { type: 'user', userId: detail.userId },
        baseVersion: detail.version,
        changes: userChanges.value
      }
    }

    saving.value = true
    try {
      const result = await savePermissionMatrix(payload)
      notifications.success(result.message, 'Права сохранены')
      remoteChanged.value = false

      await loadOverview({ silent: true, force: true })
      if (mode.value === 'users' && selectedUserId.value) {
        await loadUser(selectedUserId.value, { silent: true, force: true })
      }
      return true
    } catch (error: any) {
      const status = Number(error?.statusCode ?? error?.status ?? error?.response?.status)

      if (status === 409) {
        conflict.value = {
          message: error?.data?.message || error?.statusMessage ||
            'Права доступа были изменены другим администратором. Обновите данные.',
          version: error?.data?.data?.version ?? null
        }
      } else {
        notifications.error(
          error?.data?.message || error?.statusMessage || 'Не удалось сохранить изменения',
          'Ошибка сохранения'
        )
      }
      return false
    } finally {
      saving.value = false
    }
  }

  async function resetRole(role: string): Promise<boolean> {
    if (resettingRole.value) return false
    resettingRole.value = true
    try {
      const result = await resetRolePermissions(role)
      notifications.success(result.message, 'Права сброшены')
      await reloadAll()
      return true
    } catch (error: any) {
      notifications.error(
        error?.data?.message || error?.statusMessage || 'Не удалось сбросить права роли',
        'Ошибка'
      )
      return false
    } finally {
      resettingRole.value = false
    }
  }

  async function copyRole(from: string, to: string): Promise<boolean> {
    if (copyingRole.value) return false
    copyingRole.value = true
    try {
      const result = await copyRolePermissions(from, to)
      notifications.success(result.message, 'Права скопированы')
      await reloadAll()
      return true
    } catch (error: any) {
      notifications.error(
        error?.data?.message || error?.statusMessage || 'Не удалось скопировать права',
        'Ошибка'
      )
      return false
    } finally {
      copyingRole.value = false
    }
  }

  function dismissConflict(): void {
    conflict.value = null
  }

  async function acceptServerState(): Promise<void> {
    await reloadAll()
  }

  return {
    // состояние
    loading,
    saving,
    syncing,
    userLoading,
    resettingRole,
    copyingRole,
    mode,
    overview,
    selectedRole,
    selectedUserId,
    userDetail,
    conflict,
    remoteChanged,
    // computed
    roles,
    users,
    currentRole,
    currentUserSummary,
    roleDraft,
    roleBaseline,
    userDraft,
    userBaseline,
    userMetaBaseline,
    userMetaDraft,
    roleChanges,
    userChanges,
    hasChanges,
    hasRoleChanges,
    hasUserChanges,
    changedPages,
    warnings,
    userEffectiveAfter,
    // действия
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
  }
}
