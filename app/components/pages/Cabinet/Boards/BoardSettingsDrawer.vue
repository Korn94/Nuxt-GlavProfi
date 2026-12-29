<!-- app/components/pages/Cabinet/Boards/BoardSettingsDrawer.vue -->
<!--
  ⚙️ Боковая панель «Настройки доски» (индивидуальные настройки конкретной доски).

  Разметка строится по реестру из shared/constants/boardSettings.ts:
  - BOARD_SETTINGS_SECTIONS — карточки секций (уведомления, подписки, поведение);
  - BOARD_SETTINGS_TOGGLES — строки-тумблеры внутри секций.

  Сейчас активны настройки подписок (`subscriptions.*` — подписки на доску
  реализованы: список подписчиков ниже + провайдер аудитории уведомлений),
  остальные — ЗАГЛУШКИ (`stub: true`): тумблеры выключены и помечены «Скоро».
  API и хранение уже рабочие (PUT /api/boards/:id/settings): достаточно снять
  `stub` у нужной настройки, чтобы она стала переключаемой.

  Значения приходят в `BoardDto.settings` (эффективные: дефолты + переопределения).
-->
<template>
  <Teleport to="body">
    <Transition name="bset-drawer">
      <div
        v-if="visible"
        class="bset-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Настройки доски"
        @click.self="emit('close')"
      >
        <aside class="bset-drawer__panel">
          <header class="bset-drawer__head">
            <h3 class="bset-drawer__title">
              <Icon name="mdi:cog-outline" size="18" />
              Настройки доски
            </h3>
            <div class="bset-drawer__head-actions">
              <span v-if="store.settingsSaving" class="bset-drawer__saving">
                <Icon name="mdi:sync" size="14" class="spin" />
                Сохранение…
              </span>
              <button type="button" class="crm-icon-btn" title="Закрыть" @click="emit('close')">
                <Icon name="mdi:close" size="16" />
              </button>
            </div>
          </header>

          <div class="bset-drawer__body">
            <p v-if="board" class="bset-drawer__board">
              <Icon name="mdi:view-column-outline" size="14" />
              {{ board.name }}
            </p>

            <div v-if="!canEdit" class="bset-drawer__notice">
              <Icon name="mdi:lock-outline" size="14" />
              Менять настройки доски может только пользователь с правом редактирования
            </div>

            <section v-for="section in sections" :key="section.id" class="bset-card">
              <header class="bset-card__head">
                <span class="bset-card__icon">
                  <Icon :name="section.icon" size="18" />
                </span>
                <div>
                  <h4 class="bset-card__title">{{ section.label }}</h4>
                  <p class="bset-card__hint">{{ section.subtitle }}</p>
                </div>
              </header>

              <!-- Подписчики доски: список + добавление/удаление (право boards:edit) -->
              <PagesCabinetBoardsBoardSubscribers
                v-if="section.id === 'subscriptions'"
                :board-id="props.boardId"
              />

              <div class="bset-rows">
                <label
                  v-for="toggle in togglesOf(section.id)"
                  :key="toggle.id"
                  class="bset-row"
                  :class="{ 'bset-row--disabled': isDisabled(toggle) }"
                >
                  <span class="bset-row__text">
                    <span class="bset-row__label">
                      {{ toggle.label }}
                      <span v-if="toggle.stub" class="bset-badge">Скоро</span>
                    </span>
                    <span class="bset-row__hint">{{ toggle.hint }}</span>
                  </span>
                  <span class="toggle">
                    <input
                      type="checkbox"
                      :checked="valueOf(toggle.path)"
                      :disabled="isDisabled(toggle)"
                      @change="onToggle(toggle, $event)"
                    >
                    <span class="toggle__slider" />
                  </span>
                </label>
              </div>
            </section>

            <section class="bset-card">
              <header class="bset-card__head">
                <span class="bset-card__icon bset-card__icon--muted">
                  <Icon name="mdi:restore" size="18" />
                </span>
                <div>
                  <h4 class="bset-card__title">Сброс настроек</h4>
                  <p class="bset-card__hint">
                    Вернуть все настройки доски к значениям по умолчанию
                  </p>
                </div>
              </header>
              <div class="bset-card__actions">
                <button
                  type="button"
                  class="crm-btn crm-btn--ghost crm-btn--sm"
                  :disabled="!canEdit || !hasChanges || store.settingsSaving"
                  @click="resetSettings"
                >
                  <Icon name="mdi:restore" size="14" />
                  Сбросить
                </button>
              </div>
            </section>

            <p class="bset-drawer__footnote">
              <Icon name="mdi:information-outline" size="13" />
              Подписки на доску уже работают; остальные настройки пока сохраняются, но не влияют
              на работу доски.
            </p>
          </div>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useBoardsStore } from 'stores/boards'
import { usePermissions } from '~/composables/usePermissions'
import { useNotifications } from '~/composables/useNotifications'
import {
  BOARD_SETTINGS_SECTIONS,
  getBoardSettingsToggles,
  type BoardSettingsToggle
} from 'shared/constants/boardSettings'
import { getBoardSettingsValue, hasBoardSettingsDiff } from 'shared/utils/boardSettings'
import type { BoardSettingsPatch, BoardSettingsSectionId } from 'shared/types/boardSettings'

const props = defineProps<{
  visible: boolean
  boardId: number
}>()

const emit = defineEmits<{
  close: []
}>()

const store = useBoardsStore()
const notifications = useNotifications()
const { can } = usePermissions()

const sections = BOARD_SETTINGS_SECTIONS

/** Текущая доска панели (защита от мигания данных предыдущей доски) */
const board = computed(() => (store.currentBoard?.id === props.boardId ? store.currentBoard : null))
const settings = computed(() => board.value?.settings ?? null)

const canEdit = computed(() => can('boards', 'edit'))
/** Есть ли отличия от дефолтов (для кнопки «Сбросить») */
const hasChanges = computed(() => hasBoardSettingsDiff(settings.value))

function togglesOf(section: BoardSettingsSectionId): BoardSettingsToggle[] {
  return getBoardSettingsToggles(section)
}

function valueOf(path: string): boolean {
  return getBoardSettingsValue(settings.value, path)
}

/** Тумблер недоступен: заглушка, нет права boards:edit или идёт сохранение */
function isDisabled(toggle: BoardSettingsToggle): boolean {
  return toggle.stub || !canEdit.value || store.settingsSaving
}

/** Сохранить патч настроек (true — успешно) */
async function save(patch: BoardSettingsPatch): Promise<boolean> {
  try {
    await store.updateBoardSettings(patch)
    return true
  } catch (error: any) {
    notifications.error(error?.data?.statusMessage || 'Не удалось сохранить настройки доски')
    return false
  }
}

function onToggle(toggle: BoardSettingsToggle, event: Event): void {
  if (toggle.stub) return
  const target = event.target as HTMLInputElement | null
  if (!target) return
  // Патч по одной настройке: `{ <секция>: { <ключ>: значение } }`
  const patch = { [toggle.section]: { [toggle.key]: target.checked } } as BoardSettingsPatch
  void save(patch)
}

async function resetSettings(): Promise<void> {
  if (!canEdit.value || !hasChanges.value || store.settingsSaving) return
  const ok = await save({ notifications: null, subscriptions: null, behavior: null })
  if (ok) {
    notifications.success('Настройки доски сброшены к значениям по умолчанию', 'Готово')
  }
}
</script>

<style lang="scss" scoped>
.bset-drawer {
  position: fixed;
  inset: 0;
  z-index: 130;
  display: flex;
  justify-content: flex-end;
  background: rgba(0, 0, 0, 0.55);

  &__panel {
    width: min(460px, 100vw);
    height: 100%;
    display: flex;
    flex-direction: column;
    background: var(--crm-bg-base);
    border-left: 1px solid var(--crm-border);
    box-shadow: var(--crm-shadow-lg);
  }

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 14px 16px;
    border-bottom: 1px solid var(--crm-border);
    background: var(--crm-bg-surface);
    flex-shrink: 0;
  }

  &__title {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    font-size: var(--crm-text-md);
    font-weight: 600;
    color: var(--crm-text-primary);
  }

  &__head-actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  &__saving {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
  }

  &__body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 12px 16px 20px;
    scrollbar-width: thin;
    scrollbar-color: var(--crm-bg-overlay) transparent;
  }

  &__board {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    font-size: var(--crm-text-sm);
    font-weight: 600;
    color: var(--crm-text-secondary);
  }

  &__notice {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 10px;
    border-radius: var(--crm-radius-md);
    background: var(--crm-bg-surface);
    border: 1px solid var(--crm-border);
    color: var(--crm-text-muted);
    font-size: var(--crm-text-xs);
  }

  &__footnote {
    display: flex;
    align-items: flex-start;
    gap: 6px;
    margin: 0;
    font-size: var(--crm-text-xs);
    line-height: 1.45;
    color: var(--crm-text-muted);
  }
}

.bset-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px 16px;
  background: var(--crm-bg-surface);
  border: 1px solid var(--crm-border);
  border-radius: var(--crm-radius-lg);

  &__head {
    display: flex;
    align-items: flex-start;
    gap: 10px;
  }

  &__icon {
    width: 32px;
    height: 32px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    border-radius: var(--crm-radius-md);
    background: var(--crm-accent-dim);
    color: var(--crm-accent);

    &--muted {
      background: var(--crm-bg-overlay);
      color: var(--crm-text-muted);
    }
  }

  &__title {
    margin: 0;
    font-size: var(--crm-text-sm);
    font-weight: 600;
    color: var(--crm-text-primary);
  }

  &__hint {
    margin: 3px 0 0;
    font-size: var(--crm-text-xs);
    line-height: 1.45;
    color: var(--crm-text-muted);
  }

  &__empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 14px 10px;
    border-radius: var(--crm-radius-md);
    background: var(--crm-bg-elevated);
    border: 1px dashed var(--crm-border);
    color: var(--crm-text-muted);
    font-size: var(--crm-text-xs);
    text-align: center;
  }

  &__actions {
    display: flex;
    justify-content: flex-end;
  }
}

// ── СТРОКИ-ТУМБЛЕРЫ ──────────────────────────────────
.bset-rows {
  display: flex;
  flex-direction: column;
}

.bset-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 0;
  border-top: 1px solid var(--crm-border);
  cursor: pointer;

  &:first-child {
    border-top: none;
    padding-top: 0;
  }

  &:last-child {
    padding-bottom: 0;
  }

  &--disabled {
    opacity: 0.55;
    cursor: default;
  }

  &__text {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  &__label {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    font-size: var(--crm-text-sm);
    color: var(--crm-text-secondary);
  }

  &__hint {
    font-size: var(--crm-text-xs);
    line-height: 1.4;
    color: var(--crm-text-muted);
  }
}

.bset-badge {
  padding: 1px 6px;
  border-radius: 8px;
  background: var(--crm-bg-overlay);
  border: 1px solid var(--crm-border);
  color: var(--crm-text-muted);
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.02em;
}

// ── ТУМБЛЕР (checkbox как switch) ─────────────────────
.toggle {
  position: relative;
  display: inline-flex;
  flex-shrink: 0;

  input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: pointer;

    &:disabled {
      cursor: default;
    }
  }

  &__slider {
    position: relative;
    width: 40px;
    height: 22px;
    border-radius: 11px;
    background: var(--crm-bg-overlay);
    border: 1px solid var(--crm-border);
    transition: var(--crm-transition);

    &::after {
      content: '';
      position: absolute;
      top: 2px;
      left: 2px;
      width: 16px;
      height: 16px;
      border-radius: 50%;
      background: var(--crm-text-secondary);
      transition: var(--crm-transition);
    }
  }

  input:checked + &__slider {
    background: var(--crm-accent-dim);
    border-color: var(--crm-accent-border);

    &::after {
      transform: translateX(18px);
      background: var(--crm-accent);
    }
  }

  input:disabled + &__slider {
    opacity: 0.6;
  }
}

.bset-drawer-enter-active,
.bset-drawer-leave-active {
  transition: opacity 0.2s ease;
}

.bset-drawer-enter-active .bset-drawer__panel,
.bset-drawer-leave-active .bset-drawer__panel {
  transition: transform 0.24s cubic-bezier(0.4, 0, 0.2, 1);
}

.bset-drawer-enter-from,
.bset-drawer-leave-to {
  opacity: 0;
}

.bset-drawer-enter-from .bset-drawer__panel,
.bset-drawer-leave-to .bset-drawer__panel {
  transform: translateX(24px);
}

.spin {
  animation: bset-spin 1s linear infinite;
}

@keyframes bset-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
