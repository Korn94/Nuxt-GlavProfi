<!-- app/components/pages/Cabinet/settings/permissions/shared/MatrixTable.vue -->
<template>
  <div class="matrix-table">
    <!-- Тулбар: поиск + фильтр -->
    <div class="matrix-toolbar">
      <div class="matrix-search">
        <Icon name="mdi:magnify" size="16" />
        <input
          v-model="search"
          type="text"
          class="matrix-search__input"
          placeholder="Поиск по разделам..."
        >
        <button v-if="search" type="button" class="matrix-search__clear" @click="search = ''">
          <Icon name="mdi:close" size="14" />
        </button>
      </div>
      <label class="matrix-filter">
        <input v-model="onlyChanged" type="checkbox">
        <span>Только изменённые</span>
      </label>
    </div>

    <!-- Пустое состояние поиска -->
    <div v-if="groups.length === 0" class="matrix-empty">
      <Icon name="mdi:filter-variant-remove" size="40" />
      <p>Разделы не найдены</p>
    </div>

    <!-- Таблица матрицы -->
    <div v-else class="matrix-scroll">
      <table class="matrix">
        <thead>
          <tr>
            <th class="matrix__col-page">Раздел</th>
            <th
              v-for="action in ACTIONS"
              :key="action"
              class="matrix__col-action"
              :title="ACTION_DESCRIPTIONS[action]"
            >
              <span class="matrix__col-label">
                {{ ACTION_LABELS[action] }}
                <Icon
                  v-if="action === 'special'"
                  name="mdi:information-outline"
                  size="12"
                  class="matrix__col-info"
                  :title="ACTION_DESCRIPTIONS[action]"
                />
              </span>
            </th>
            <th class="matrix__col-actions"></th>
          </tr>
        </thead>

        <tbody v-for="group in groups" :key="group.id">
          <tr class="matrix__group-row">
            <td :colspan="ACTIONS.length + 2">
              <Icon :name="group.icon" size="14" />
              <span>{{ group.label }}</span>
            </td>
          </tr>

          <tr
            v-for="entry in group.pages"
            :key="entry.slug"
            class="matrix__row"
            :class="{ 'matrix__row--dirty': isDirty(entry.slug) }"
          >
            <td class="matrix__page-cell">
              <div class="matrix__page">
                <Icon :name="entry.icon" size="16" class="matrix__page-icon" />
                <div class="matrix__page-text">
                  <span class="matrix__page-label" :title="entry.description">
                    {{ entry.label }}
                    <Icon
                      v-if="entry.critical"
                      name="mdi:alert-decagram"
                      size="13"
                      class="matrix__critical"
                      :title="CRITICAL_PAGE_HINT"
                    />
                    <Icon
                      v-if="entry.specialHint"
                      name="mdi:lightning-bolt"
                      size="13"
                      class="matrix__special"
                      :title="`Спец. операции: ${entry.specialHint}`"
                    />
                  </span>
                  <span v-if="mode === 'user'" class="matrix__page-hint">
                    {{ effectiveSummary(entry.slug) }}
                  </span>
                </div>
              </div>
            </td>

            <td v-for="action in ACTIONS" :key="action" class="matrix__cell">
              <PagesCabinetSettingsPermissionsSharedMatrixCell
                :mode="mode"
                :action="action"
                :supported="entry.actions.includes(action)"
                :value="mode === 'role' ? rolePerms(entry.slug)[PERMISSION_FLAG_BY_ACTION[action]] : undefined"
                :override-value="mode === 'user' ? overridePerms(entry.slug)[PERMISSION_FLAG_BY_ACTION[action]] : undefined"
                :inherited="mode === 'user' ? basePerms(entry.slug)[PERMISSION_FLAG_BY_ACTION[action]] : undefined"
                :effective="mode === 'user' ? effectivePerms(entry.slug)[PERMISSION_FLAG_BY_ACTION[action]] : undefined"
                :disabled="disabled"
                :special-hint="entry.specialHint"
                @change="(value) => handleCellChange(entry.slug, action, value)"
              />
            </td>

            <td class="matrix__row-actions">
              <!-- Пресеты для роли -->
              <template v-if="mode === 'role'">
                <button
                  type="button"
                  class="row-btn"
                  title="Только чтение"
                  :disabled="disabled"
                  @click="emit('rolePreset', entry.slug, 'read')"
                >
                  <Icon name="mdi:eye-outline" size="14" />
                </button>
                <button
                  type="button"
                  class="row-btn"
                  title="Создание и редактирование"
                  :disabled="disabled"
                  @click="emit('rolePreset', entry.slug, 'standard')"
                >
                  <Icon name="mdi:check-decagram-outline" size="14" />
                </button>
                <button
                  type="button"
                  class="row-btn"
                  title="Полный доступ"
                  :disabled="disabled"
                  @click="emit('rolePreset', entry.slug, 'full')"
                >
                  <Icon name="mdi:shield-check-outline" size="14" />
                </button>
                <button
                  type="button"
                  class="row-btn"
                  title="Нет доступа"
                  :disabled="disabled"
                  @click="emit('rolePreset', entry.slug, 'none')"
                >
                  <Icon name="mdi:cancel" size="14" />
                </button>
              </template>

              <!-- Пресеты для пользователя -->
              <template v-else>
                <button
                  type="button"
                  class="row-btn"
                  title="Как у роли (сбросить индивидуальные права)"
                  :disabled="disabled"
                  @click="emit('userPreset', entry.slug, 'inherit')"
                >
                  <Icon name="mdi:undo-variant" size="14" />
                </button>
                <button
                  type="button"
                  class="row-btn"
                  title="Разрешить всё"
                  :disabled="disabled"
                  @click="emit('userPreset', entry.slug, 'allow')"
                >
                  <Icon name="mdi:check-all" size="14" />
                </button>
                <button
                  type="button"
                  class="row-btn"
                  title="Запретить всё"
                  :disabled="disabled"
                  @click="emit('userPreset', entry.slug, 'deny')"
                >
                  <Icon name="mdi:close-box-multiple-outline" size="14" />
                </button>
                <button
                  type="button"
                  class="row-btn"
                  :class="{ 'row-btn--meta': hasMeta(entry.slug) }"
                  :title="metaTitle(entry.slug)"
                  :disabled="disabled"
                  @click="emit('meta', entry.slug)"
                >
                  <Icon name="mdi:note-text-outline" size="14" />
                </button>
              </template>

              <!-- Откат изменений строки -->
              <button
                v-if="isDirty(entry.slug)"
                type="button"
                class="row-btn row-btn--revert"
                title="Отменить изменения строки"
                :disabled="disabled"
                @click="emit('revert', entry.slug)"
              >
                <Icon name="mdi:restore" size="14" />
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  ACTION_DESCRIPTIONS,
  ACTION_LABELS,
  CRITICAL_PAGE_HINT,
  PERMISSION_FLAG_BY_ACTION,
  VALID_PAGE_ACTIONS,
  getCatalogGroups,
  type PageAction,
  type PageSlug
} from 'shared/constants/permissions'
import {
  emptyNullablePagePermissions,
  emptyPagePermissions,
  formatMskDateTime,
  normalizeOverride,
  normalizePagePermissions,
  nullablePermissionsEqual,
  pagePermissionsEqual,
  resolvePagePermissions,
  type NullablePagePermissions
} from 'shared/utils/permissions'
import type { PagePermissions } from 'shared/types/permissions'
import type { OverrideMeta } from '~/composables/usePermissionsApi'
import type { RolePreset, UserPreset } from '../composables/usePermissionMatrix'

const ACTIONS: PageAction[] = VALID_PAGE_ACTIONS

const props = withDefaults(defineProps<{
  mode: 'role' | 'user'
  draft: Record<string, PagePermissions> | Record<string, NullablePagePermissions>
  baseline: Record<string, PagePermissions> | Record<string, NullablePagePermissions>
  basePermissions?: Record<string, PagePermissions>
  meta?: Record<string, OverrideMeta>
  metaBaseline?: Record<string, OverrideMeta>
  disabled?: boolean
}>(), {
  basePermissions: () => ({}),
  meta: () => ({}),
  metaBaseline: () => ({}),
  disabled: false
})

const emit = defineEmits<{
  toggle: [pageSlug: PageSlug, action: PageAction, value: boolean | null]
  rolePreset: [pageSlug: PageSlug, preset: RolePreset]
  userPreset: [pageSlug: PageSlug, preset: UserPreset]
  meta: [pageSlug: PageSlug]
  revert: [pageSlug: PageSlug]
}>()

const search = ref('')
const onlyChanged = ref(false)

function rolePerms(slug: PageSlug): PagePermissions {
  return (props.draft as Record<string, PagePermissions>)[slug] ?? emptyPagePermissions()
}

function roleBaseline(slug: PageSlug): PagePermissions {
  return normalizePagePermissions(slug, (props.baseline as Record<string, PagePermissions>)[slug] ?? null)
}

function overridePerms(slug: PageSlug): NullablePagePermissions {
  return (props.draft as Record<string, NullablePagePermissions>)[slug] ?? emptyNullablePagePermissions()
}

function overrideBaseline(slug: PageSlug): NullablePagePermissions {
  return normalizeOverride(slug, (props.baseline as Record<string, NullablePagePermissions>)[slug] ?? null)
}

function basePerms(slug: PageSlug): PagePermissions {
  return props.basePermissions?.[slug] ?? emptyPagePermissions()
}

function effectivePerms(slug: PageSlug): PagePermissions {
  return resolvePagePermissions(slug, basePerms(slug), overridePerms(slug))
}

function effectiveSummary(slug: PageSlug): string {
  const effective = effectivePerms(slug)
  const granted = ACTIONS.filter(action => effective[PERMISSION_FLAG_BY_ACTION[action]])
  if (granted.length === 0) return 'Итог: доступа нет'
  return `Итог: ${granted.map(action => ACTION_LABELS[action]).join(', ')}`
}

function hasMeta(slug: PageSlug): boolean {
  const meta = props.meta?.[slug]
  if (!meta) return false
  return Boolean(meta.reason) || Boolean(meta.expiresAt)
}

function metaTitle(slug: PageSlug): string {
  const meta = props.meta?.[slug]
  if (!meta || (!meta.reason && !meta.expiresAt)) {
    return 'Причина и срок действия индивидуальных прав'
  }
  const parts: string[] = []
  if (meta.reason) parts.push(`Причина: ${meta.reason}`)
  if (meta.expiresAt) parts.push(`Действует до: ${formatMskDateTime(meta.expiresAt)} (МСК)`)
  return parts.join(' · ')
}

function isDirty(slug: PageSlug): boolean {
  if (props.mode === 'role') {
    return !pagePermissionsEqual(rolePerms(slug), roleBaseline(slug))
  }

  if (!nullablePermissionsEqual(overridePerms(slug), overrideBaseline(slug))) return true

  const metaNext = props.meta?.[slug] ?? { reason: null, expiresAt: null }
  const metaPrev = props.metaBaseline?.[slug] ?? { reason: null, expiresAt: null }
  return (metaPrev.reason ?? null) !== (metaNext.reason ?? null) ||
    (metaPrev.expiresAt ?? null) !== (metaNext.expiresAt ?? null)
}

const groups = computed(() => {
  const query = search.value.trim().toLowerCase()
  return getCatalogGroups()
    .map(group => ({
      ...group,
      pages: group.pages.filter(entry => {
        if (query) {
          const haystack = `${entry.label} ${entry.description} ${entry.slug}`.toLowerCase()
          if (!haystack.includes(query)) return false
        }
        if (onlyChanged.value && !isDirty(entry.slug)) return false
        return true
      })
    }))
    .filter(group => group.pages.length > 0)
})

function handleCellChange(slug: PageSlug, action: PageAction, value: boolean | null): void {
  emit('toggle', slug, action, value)
}
</script>

<style lang="scss" scoped>
.matrix-table {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
}

// ── ТУЛБАР ───────────────────────────────────────────────
.matrix-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.matrix-search {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex: 1 1 240px;
  max-width: 360px;
  padding: 0 0.75rem;
  height: 36px;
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

  &__clear {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    padding: 0;
    background: transparent;
    border: none;
    border-radius: var(--crm-radius-sm);
    color: var(--crm-text-muted);
    cursor: pointer;

    &:hover {
      background: var(--crm-bg-overlay);
      color: var(--crm-text-primary);
    }
  }
}

.matrix-filter {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  font-size: var(--crm-text-sm);
  color: var(--crm-text-secondary);
  cursor: pointer;
  user-select: none;

  input {
    accent-color: var(--crm-accent);
    cursor: pointer;
  }
}

// ── ПУСТОЕ СОСТОЯНИЕ ─────────────────────────────────────
.matrix-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 2rem;
  color: var(--crm-text-muted);
  background: var(--crm-bg-elevated);
  border: 1px dashed var(--crm-border-hover);
  border-radius: var(--crm-radius-lg);

  p {
    margin: 0;
    font-size: var(--crm-text-sm);
  }
}

// ── ТАБЛИЦА ──────────────────────────────────────────────
.matrix-scroll {
  overflow-x: auto;
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-lg);
  background: var(--crm-bg-surface);
  scrollbar-width: thin;
  scrollbar-color: var(--crm-bg-overlay) transparent;

  &::-webkit-scrollbar {
    height: 6px;
  }

  &::-webkit-scrollbar-thumb {
    background: var(--crm-bg-overlay);
    border-radius: 3px;
  }
}

.matrix {
  width: 100%;
  min-width: 780px;
  border-collapse: collapse;
  font-family: var(--crm-font-sans);

  thead th {
    position: sticky;
    top: 0;
    z-index: 2;
    padding: 0.625rem 0.75rem;
    background: var(--crm-bg-elevated);
    border-bottom: 1px solid var(--crm-border);
    font-size: var(--crm-text-xs);
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--crm-text-muted);
  }

  &__col-page {
    text-align: left;
    min-width: 260px;
  }

  &__col-label {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  &__col-info {
    color: var(--crm-text-muted);
    opacity: 0.7;
    cursor: help;
    vertical-align: -2px;
  }

  &__col-action {
    width: 92px;
    text-align: center;
  }

  &__col-actions {
    width: 150px;
  }

  &__group-row td {
    padding: 0.5rem 0.75rem;
    background: var(--crm-bg-overlay);
    border-top: 1px solid var(--crm-border);
    font-size: var(--crm-text-xs);
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--crm-text-secondary);

    svg {
      vertical-align: -2px;
      margin-right: 0.375rem;
      color: var(--crm-text-muted);
    }
  }

  &__row {
    border-top: 1px solid var(--crm-border);
    transition: background var(--crm-transition);

    &:hover {
      background: var(--crm-bg-elevated);
    }

    &--dirty {
      background: var(--crm-accent-dim);
      box-shadow: inset 3px 0 0 0 var(--crm-accent);

      &:hover {
        background: var(--crm-accent-dim);
      }
    }
  }

  &__page-cell {
    padding: 0.5rem 0.75rem;
  }

  &__page {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    min-width: 0;
  }

  &__page-icon {
    flex-shrink: 0;
    color: var(--crm-text-secondary);
  }

  &__page-text {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }

  &__page-label {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    font-size: var(--crm-text-md);
    font-weight: 500;
    color: var(--crm-text-primary);
    white-space: nowrap;
  }

  &__special {
    color: var(--crm-accent);
  }

  &__critical {
    color: var(--crm-warning);
  }

  &__page-hint {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 320px;
  }

  &__cell {
    padding: 0.375rem;
    text-align: center;
  }

  &__row-actions {
    padding: 0.375rem 0.75rem 0.375rem 0.25rem;
    text-align: right;
    white-space: nowrap;
  }
}

// ── КНОПКИ СТРОКИ ────────────────────────────────────────
.row-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  margin-left: 2px;
  padding: 0;
  background: transparent;
  border: 1px solid transparent;
  border-radius: var(--crm-radius-sm);
  color: var(--crm-text-muted);
  cursor: pointer;
  transition: all var(--crm-transition);

  &:hover:not(:disabled) {
    background: var(--crm-bg-overlay);
    border-color: var(--crm-border-hover);
    color: var(--crm-text-primary);
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }

  &--meta {
    color: var(--crm-accent);
  }

  &--revert {
    color: var(--crm-warning);

    &:hover:not(:disabled) {
      background: var(--crm-warning-dim);
      border-color: rgba(245, 166, 35, 0.35);
      color: var(--crm-warning);
    }
  }
}

@media (max-width: 768px) {
  .matrix {
    min-width: 640px;

    &__col-page {
      min-width: 200px;
    }

    &__page-label {
      font-size: var(--crm-text-sm);
    }

    &__page-hint {
      max-width: 180px;
    }
  }
}
</style>
