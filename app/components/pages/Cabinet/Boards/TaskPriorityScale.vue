<!-- app/components/pages/Cabinet/Boards/TaskPriorityScale.vue -->
<!--
  🎚️ Шкала приоритета задачи (0–10) — единый вид приоритета на всех экранах досок.
  - variant="bar"    — только чтение: тонкая линия из 10 прямоугольников (низ карточки);
  - variant="slider" — линия из 10 делений + ползунок (drag, клик, клавиатура, тач).
  Позиция 0 — «приоритет не задан» (ни одно деление не зажжено, шайба у левого края);
  на карточке задачи и в списках шкала при 0 не выводится вовсе — см. hasBoardTaskPriority().
  Зажжённые деления (1..N) окрашены в цвет зоны приоритета — getBoardTaskPriorityTone().
-->
<template>
  <div
    v-if="variant === 'bar'"
    class="prio-bar"
    :class="`prio-bar--${tone}`"
    :title="tooltip"
    role="img"
    :aria-label="tooltip"
  >
    <span
      v-for="step in steps"
      :key="step"
      class="prio-bar__seg"
      :class="{ 'prio-bar__seg--on': step <= level }"
    />
  </div>

  <div
    v-else
    class="prio-slider"
    :class="[`prio-slider--${tone}`, { 'prio-slider--disabled': disabled }]"
  >
    <div class="prio-slider__track">
      <!-- Линия — та же шкала из 10 прямоугольников, что и на карточке задачи -->
      <div class="prio-bar" :class="`prio-bar--${tone}`">
        <span
          v-for="step in steps"
          :key="step"
          class="prio-bar__seg"
          :class="{ 'prio-bar__seg--on': step <= level }"
        />
      </div>

      <!-- Шайба едет по линии; позиция совпадает с бегунком input[type=range] -->
      <span class="prio-slider__puck" :style="puckStyle" />

      <input
        class="prio-slider__input"
        type="range"
        :min="PRIORITY_NONE"
        :max="PRIORITY_MAX"
        step="1"
        :value="level"
        :disabled="disabled"
        :aria-label="tooltip"
        :aria-valuetext="tooltip"
        @input="onInput"
      />
    </div>

    <!-- Подпись под треком: своя строка, поэтому длина текста не сжимает ползунок -->
    <div class="prio-slider__meta">
      <span class="prio-slider__value">{{ levelText }} / {{ PRIORITY_MAX }}</span>
      <span class="prio-slider__label">{{ label }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  BOARD_TASK_PRIORITY_MAX,
  BOARD_TASK_PRIORITY_MIN,
  BOARD_TASK_PRIORITY_NONE,
  BOARD_TASK_PRIORITY_STEPS,
  getBoardTaskPriorityLabel,
  getBoardTaskPriorityTone,
  normalizeBoardTaskPriority
} from 'shared/types/boards'

const props = withDefaults(
  defineProps<{
    /** Текущий приоритет (0..10; 0 — приоритет не задан) */
    modelValue: number
    /** 'bar' — линия-индикатор, 'slider' — линия с делениями и ползунком */
    variant?: 'bar' | 'slider'
    /** Запрет изменения (нет права boards:edit) */
    disabled?: boolean
  }>(),
  { variant: 'bar', disabled: false }
)

const emit = defineEmits<{ 'update:modelValue': [value: number] }>()

const PRIORITY_NONE = BOARD_TASK_PRIORITY_NONE
const PRIORITY_MIN = BOARD_TASK_PRIORITY_MIN
const PRIORITY_MAX = BOARD_TASK_PRIORITY_MAX

/** Деления шкалы: 1..10 (позиция 0 — «не задан», ни одно деление не зажигает) */
const steps = Array.from({ length: BOARD_TASK_PRIORITY_STEPS }, (_, index) => PRIORITY_MIN + index)

const level = computed(() => normalizeBoardTaskPriority(props.modelValue))
const tone = computed(() => getBoardTaskPriorityTone(level.value))
const label = computed(() => getBoardTaskPriorityLabel(level.value))
/** Вместо «0 / 10» показываем прочерк — «— / 10» читается как «приоритет не задан» */
const levelText = computed(() => (level.value === PRIORITY_NONE ? '—' : String(level.value)))
const tooltip = computed(() =>
  level.value === PRIORITY_NONE
    ? 'Приоритет не задан'
    : `Приоритет ${level.value} из ${PRIORITY_MAX} · ${label.value}`
)

/**
 * Позиция шайбы на линии: центр бегунка range ходит в пределах [thumb/2, 100% - thumb/2],
 * поэтому шайбу считаем по той же формуле — она всегда точно под курсором/пальцем.
 * Отсчёт от позиции 0 («нет приоритета»): 0 — у левого края, 10 — у правого.
 */
const puckStyle = computed<Record<string, string>>(() => {
  const ratio = (level.value - PRIORITY_NONE) / (PRIORITY_MAX - PRIORITY_NONE)
  return { left: `calc(var(--prio-thumb) / 2 + (100% - var(--prio-thumb)) * ${ratio})` }
})

function onInput(event: Event): void {
  if (props.disabled) return
  const next = normalizeBoardTaskPriority((event.target as HTMLInputElement).value)
  if (next !== props.modelValue) emit('update:modelValue', next)
}
</script>

<style lang="scss" scoped>
.prio-bar {
  --prio-color: var(--crm-info);

  display: flex;
  align-items: stretch;
  gap: 2px;
  width: 100%;
  height: 2px;
  pointer-events: none;

  &__seg {
    flex: 1;
    min-width: 0;
    border-radius: 1px;
    background: var(--crm-border-hover);
    transition: background var(--crm-transition);

    &--on {
      background: var(--prio-color);
    }
  }

  // Приоритет не задан: ни одно деление не зажжено, шкала целиком серая
  &--none {
    --prio-color: var(--crm-text-muted);
  }

  &--low {
    --prio-color: var(--crm-info);
  }

  &--medium {
    --prio-color: var(--crm-accent);
  }

  &--high {
    --prio-color: var(--crm-warning);
  }

  &--urgent {
    --prio-color: var(--crm-danger);
  }
}

.prio-slider {
  --prio-thumb: 12px;
  --prio-color: var(--crm-info);
  // Внешняя обводка-кольцо вокруг шайбы (при наведении / фокусе) — серая
  --prio-ring: rgba(138, 143, 168, 0.4);

  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;

  // Приоритет не задан: шайба серая (у левого края), деления не зажжены
  &--none {
    --prio-color: var(--crm-text-muted);
  }

  &--low {
    --prio-color: var(--crm-info);
  }

  &--medium {
    --prio-color: var(--crm-accent);
  }

  &--high {
    --prio-color: var(--crm-warning);
  }

  &--urgent {
    --prio-color: var(--crm-danger);
  }

  &__track {
    position: relative;
    display: flex;
    align-items: center;
    width: 100%;
    height: 18px;
  }

  // Шайба: едет по линии, заливка цветом зоны + белая обводка
  &__puck {
    position: absolute;
    top: 50%;
    width: var(--prio-thumb);
    height: var(--prio-thumb);
    transform: translate(-50%, -50%);
    border: 2px solid #fff;
    border-radius: 50%;
    background: var(--prio-color);
    box-shadow: var(--crm-shadow-sm);
    pointer-events: none;
    transition: background var(--crm-transition);
  }

  &__input {
    position: absolute;
    left: 0;
    right: 0;
    top: 50%;
    width: 100%;
    height: var(--prio-thumb);
    margin: 0;
    padding: 0;
    transform: translateY(-50%);
    appearance: none;
    -webkit-appearance: none;
    background: transparent;
    cursor: pointer;

    &:focus {
      outline: none;
    }

    &::-webkit-slider-runnable-track {
      height: var(--prio-thumb);
      background: transparent;
    }

    // Нативный бегунок прозрачный — он только ловит ввод (drag/клик/клавиатура),
    // визуально по линии едет наша шайба (__puck)
    &::-webkit-slider-thumb {
      box-sizing: border-box;
      width: var(--prio-thumb);
      height: var(--prio-thumb);
      margin-top: 0;
      -webkit-appearance: none;
      appearance: none;
      border: none;
      border-radius: 50%;
      background: transparent;
      box-shadow: none;
      cursor: grab;
    }

    &::-moz-range-track {
      height: var(--prio-thumb);
      background: transparent;
      border: none;
    }

    &::-moz-range-thumb {
      box-sizing: border-box;
      width: var(--prio-thumb);
      height: var(--prio-thumb);
      border: none;
      border-radius: 50%;
      background: transparent;
      box-shadow: none;
      cursor: grab;
    }

    &:active::-webkit-slider-thumb {
      cursor: grabbing;
    }

    &:active::-moz-range-thumb {
      cursor: grabbing;
    }
  }

  // Мягкое кольцо вокруг шайбы при наведении / фокусе с клавиатуры
  &__track:has(.prio-slider__input:hover) .prio-slider__puck,
  &__track:has(.prio-slider__input:focus-visible) .prio-slider__puck {
    box-shadow: var(--crm-shadow-sm), 0 0 0 4px var(--prio-ring);
  }

  // Подпись под треком: своя строка — длина текста не сжимает ползунок
  &__meta {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    min-height: 14px;
  }

  &__value {
    font-size: var(--crm-text-sm);
    font-weight: 600;
    color: var(--prio-color);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  &__label {
    font-size: var(--crm-text-xs);
    color: var(--crm-text-muted);
    white-space: nowrap;
  }

  &--disabled {
    opacity: 0.6;

    .prio-slider__input,
    .prio-slider__input::-webkit-slider-thumb,
    .prio-slider__input::-moz-range-thumb {
      cursor: default;
    }
  }
}
</style>
