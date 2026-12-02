<template>
  <!--
    ⚠️ Microdata (`itemscope`/`itemprop`/`itemtype`) здесь больше НЕ используется.
    Раньше каждый ряд был отдельным `Service` с вложенным `Offer`, а позиции
    деталей и доп. работ вообще не привязывались ни к одному свойству и висели
    «сиротами». Одновременно те же сущности описывались в JSON-LD страницы —
    получалось два источника правды об одних и тех же ценах.
    Теперь единственный машиночитаемый источник — JSON-LD (usePriceSeo),
    а здесь остаётся обычная семантика списка `<dl>`.
  -->
  <dl class="work-item">
    <!-- Название работы -->
    <dt class="work-item__title-wrap">
      <button
        class="copy-btn"
        :title="item.isCopied ? 'Скопировано' : 'Скопировать'"
        :aria-label="item.isCopied ? 'Скопировано' : `Скопировать: ${item.name}`"
        @click="dataStore.copyToClipboard(item)"
      >
        <!--
          Иконка берётся из общего спрайта страницы (`ui/PriceIconsSprite.vue`),
          а не из `<Icon>`: при `icon.mode: 'svg'` @nuxt/icon вставлял полный SVG
          в каждую из 370 строк — 739 Б и 4 DOM-узла на строку (267 КБ HTML).
          `<use>` — ссылка на символ в том же документе: работает без JS,
          цвет (в т. ч. hover) наследуется через currentColor внутри символов.
        -->
        <svg class="copy-btn__icon" aria-hidden="true">
          <use :href="item.isCopied ? '#gp-i-copy-done' : '#gp-i-copy'" />
        </svg>
      </button>

      <span
        class="work-item__title"
        :class="{ 'is-clickable': isToggleable }"
        @click="isToggleable && uiStore.toggleSubItems(item.id)"
      >
        <!--
          Подсветку рендерим только при активном поиске. При пустом запросе
          highlightText() возвращает один сегмент, но обёртки (`span` + `span`)
          всё равно попадали в HTML на каждую из 842 строк.
          ⚠️ У `.work-item__title` стоит `white-space: pre-wrap`, поэтому
          интерполяцию пишем БЕЗ переносов строк вокруг: иначе отступы шаблона
          превратятся в видимые пробелы перед названием.
        -->
        <input
          v-if="isEditing"
          v-model="editStore.editingItemData.name"
          class="edit-input"
          style="width: 80%"
        />
        <template v-else-if="isSearching">
          <span
            v-for="(part, index) in splitText(item.name)"
            :key="index"
            :class="{ highlight: part.isMatch }"
          >{{ part.text }}</span>
        </template>
        <template v-else>{{ item.name }}</template>

        <Icon
          v-if="isToggleable"
          :name="isSubItemsOpen ? 'mdi:chevron-up' : 'mdi:chevron-down'"
          size="16"
          class="work-item__toggle"
        />
      </span>
    </dt>

    <!-- Цена -->
    <dd class="work-item__meta">
      <span v-if="editStore.editingItemId !== item.id" class="price-badge">
        <span v-if="price.amount" class="price-badge__value">{{ price.amount }}</span>
        <span
          class="price-badge__unit"
          :class="{ 'price-badge__unit--note': !price.amount }"
        >{{ price.unit }}</span>
      </span>

      <template v-else>
        <input
          v-model="editStore.editingItemData.unit"
          class="edit-input"
          style="width: 55px"
        />
        <input
          v-model.number="editStore.editingItemData.price"
          class="edit-input"
          style="width: 80px"
        />
      </template>
    </dd>

    <!--
      Три «служебных» блока ниже (кнопки сохранения, действия, добавление
      деталей) нужны только админу или в режиме правки. Раньше каждый из них
      был отдельным `v-if` и оставлял в HTML анонимного посетителя свой
      `-анкор — по три лишних узла на каждую из 842 строк.
    -->
    <template v-if="isAdmin || isEditing">
      <!-- Кнопки сохранения -->
      <div v-if="isEditing" class="edit-buttons">
        <button @click="editStore.saveEditItem">Сохранить</button>
        <button @click="editStore.cancelEditItem">Отмена</button>
      </div>

      <!-- Админ-действия -->
      <div v-if="isAdmin" class="work-item__actions">
        <button
          v-if="!searchQuery.trim()"
          class="icon-btn item-sort-handle"
          title="Перетащить"
        >
          <Icon name="mdi:drag" size="15" />
        </button>
        <button class="icon-btn" title="Редактировать" @click.stop="editStore.startEditItem(item)">
          <Icon name="bx:edit" size="15" />
        </button>
        <button
          class="icon-btn icon-btn--danger"
          title="Удалить"
          @click.stop="editStore.deleteItem(item.id)"
        >
          <Icon name="mdi:delete-forever" size="15" />
        </button>
      </div>

      <!-- Добавление деталей / доп. работ -->
      <div v-if="isAdmin" class="work-item__admin-add">
        <button
          v-if="editStore.showAddDetailForm !== item.id"
          class="mini-dashed-btn"
          @click="editStore.showAddDetail(item.id)"
        >
          + деталь
        </button>
        <div v-else class="form form--inline">
          <input v-model="editStore.newDetail.name" placeholder="Название" />
          <PagesPublicPricesUiSelectOrInput v-model="editStore.newDetail.unit" />
          <input v-model.number="editStore.newDetail.price" placeholder="Цена" />
          <button @click="editStore.addDetail">OK</button>
          <button @click="editStore.cancelAddDetail">✕</button>
        </div>

        <button
          v-if="editStore.showAddDopworkForm !== item.id"
          class="mini-dashed-btn"
          @click="editStore.showAddDopwork(item.id)"
        >
          + доп. работа
        </button>
        <div v-else class="form form--inline">
          <input v-model="editStore.newDopwork.label" placeholder="Метка" />
          <input v-model="editStore.newDopwork.dopwork" placeholder="Название" />
          <PagesPublicPricesUiSelectOrInput v-model="editStore.newDopwork.unit" />
          <input v-model.number="editStore.newDopwork.price" placeholder="Цена" />
          <button @click="editStore.addDopwork">OK</button>
          <button @click="editStore.cancelAddDopwork">✕</button>
        </div>
      </div>
    </template>

    <!--
      Вложенные строки (детали / доп. работы).
      `v-if` по hasNestedItems: в боевой БД таблицы price_item_details и
      price_additional_items сейчас пустые (0 строк на всех трёх разделах),
      а блок рендерился у каждой из 370 позиций — это 370 пустых <dd> в HTML.
      Админу блок всё равно нужен: в нём живут кнопки «+ деталь» / «+ доп. работа».
    -->
    <dd
      v-if="hasNestedItems || isAdmin"
      class="work-item__nested"
      :class="{ 'is-open': isSubItemsOpen }"
    >
      <!--
        Контейнеры — <div>, а не <dl>: внутри лежат <dl class="sub-work-item">
        и заголовок <p class="dop-work-title">, а <dl> не может содержать
        ни вложенный <dl>, ни <p> (валидаторы HTML это отмечали).
      -->
      <div v-if="item.details && item.details.length > 0" class="sub-items">
        <dl
          v-for="detail in item.details"
          :key="detail.id"
          class="sub-work-item"
        >
          <dt class="sub-work-item__title-wrap">
            <button
              class="copy-btn copy-btn--sm"
              :title="detail.isCopied ? 'Скопировано' : 'Скопировать'"
              :aria-label="detail.isCopied ? 'Скопировано' : `Скопировать: ${detail.name}`"
              @click="dataStore.copyToClipboard(detail)"
            >
              <!-- Иконка из спрайта страницы (см. ui/PriceIconsSprite.vue) -->
              <svg class="copy-btn__icon" aria-hidden="true">
                <use :href="detail.isCopied ? '#gp-i-copy-done' : '#gp-i-copy'" />
              </svg>
            </button>
            <span class="sub-work-item__title">
              <input
                v-if="editStore.editingDetailId === detail.id"
                v-model="editStore.editingDetailData.name"
                class="edit-input"
                style="width: 80%"
              />
              <template v-else-if="isSearching">
                <span
                  v-for="(part, index) in splitText(detail.name)"
                  :key="index"
                  :class="{ highlight: part.isMatch }"
                >{{ part.text }}</span>
              </template>
              <template v-else>{{ detail.name }}</template>
            </span>
          </dt>

          <dd class="sub-work-item__meta">
            <span
              v-if="editStore.editingDetailId !== detail.id"
              class="price-badge price-badge--sm"
            >
              <span v-if="partsOf(detail.price, detail.unit, item.unit).amount" class="price-badge__value">
                {{ partsOf(detail.price, detail.unit, item.unit).amount }}
              </span>
              <span
                class="price-badge__unit"
                :class="{ 'price-badge__unit--note': !partsOf(detail.price, detail.unit, item.unit).amount }"
              >{{ partsOf(detail.price, detail.unit, item.unit).unit }}</span>
            </span>

            <template v-else>
              <input v-model="editStore.editingDetailData.unit" class="edit-input" style="width: 55px" />
              <input v-model.number="editStore.editingDetailData.price" class="edit-input" style="width: 80px" />
            </template>
          </dd>

          <div v-if="editStore.editingDetailId === detail.id" class="edit-buttons">
            <button @click="editStore.saveEditDetail">Сохранить</button>
            <button @click="editStore.cancelEditDetail">Отмена</button>
          </div>

          <div v-if="isAdmin" class="work-item__actions">
            <button class="icon-btn" @click.stop="editStore.startEditDetail(detail)">
              <Icon name="bx:edit" size="14" />
            </button>
            <button class="icon-btn icon-btn--danger" @click.stop="editStore.deleteDetail(detail.id)">
              <Icon name="mdi:delete-forever" size="14" />
            </button>
          </div>
        </dl>
      </div>

      <div v-if="item.dopworks && item.dopworks.length > 0" class="sub-items sub-items--dop">
        <p class="dop-work-title">
          <Icon name="mdi:plus-circle-outline" size="14" />
          <span>Доп. работы</span>
        </p>
        <dl
          v-for="dopwork in item.dopworks"
          :key="dopwork.id"
          class="sub-work-item"
        >
          <dt class="sub-work-item__title-wrap">
            <button
              class="copy-btn copy-btn--sm"
              :title="dopwork.isCopied ? 'Скопировано' : 'Скопировать'"
              :aria-label="dopwork.isCopied ? 'Скопировано' : `Скопировать: ${dopwork.dopwork}`"
              @click="dataStore.copyToClipboard(dopwork)"
            >
              <!-- Иконка из спрайта страницы (см. ui/PriceIconsSprite.vue) -->
              <svg class="copy-btn__icon" aria-hidden="true">
                <use :href="dopwork.isCopied ? '#gp-i-copy-done' : '#gp-i-copy'" />
              </svg>
            </button>
            <span class="sub-work-item__title">
              <template v-if="editStore.editingDopworkId !== dopwork.id">
                <strong>{{ dopwork.label }}</strong>
                <template v-if="isSearching">
                  <span
                    v-for="(part, index) in splitText(dopwork.dopwork)"
                    :key="index"
                    :class="{ highlight: part.isMatch }"
                  >{{ part.text }}</span>
                </template>
                <template v-else>{{ dopwork.dopwork }}</template>
              </template>
              <template v-else>
                <input v-model="editStore.editingDopworkData.label" class="edit-input" style="width: 35%" />
                <input v-model="editStore.editingDopworkData.dopwork" class="edit-input" style="width: 45%" />
              </template>
            </span>
          </dt>

          <dd class="sub-work-item__meta">
            <span
              v-if="editStore.editingDopworkId !== dopwork.id"
              class="price-badge price-badge--sm"
            >
              <span v-if="partsOf(dopwork.price, dopwork.unit, item.unit).amount" class="price-badge__value">
                {{ partsOf(dopwork.price, dopwork.unit, item.unit).amount }}
              </span>
              <span
                class="price-badge__unit"
                :class="{ 'price-badge__unit--note': !partsOf(dopwork.price, dopwork.unit, item.unit).amount }"
              >{{ partsOf(dopwork.price, dopwork.unit, item.unit).unit }}</span>
            </span>

            <template v-else>
              <input v-model="editStore.editingDopworkData.unit" class="edit-input" style="width: 55px" />
              <input v-model.number="editStore.editingDopworkData.price" class="edit-input" style="width: 80px" />
            </template>
          </dd>

          <div v-if="editStore.editingDopworkId === dopwork.id" class="edit-buttons">
            <button @click="editStore.saveEditDopwork">Сохранить</button>
            <button @click="editStore.cancelEditDopwork">Отмена</button>
          </div>

          <div v-if="isAdmin" class="work-item__actions">
            <button class="icon-btn" @click.stop="editStore.startEditDopwork(dopwork)">
              <Icon name="bx:edit" size="14" />
            </button>
            <button class="icon-btn icon-btn--danger" @click.stop="editStore.deleteDopwork(dopwork.id)">
              <Icon name="mdi:delete-forever" size="14" />
            </button>
          </div>
        </dl>
      </div>
    </dd>
  </dl>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { usePriceUIStore, usePriceDataStore, usePriceEditStore } from 'stores/price'
import type { PriceWorkItem } from 'stores/price/types'
import { highlightText } from '~/utils/priceSearch'
import { formatPriceParts, type PriceParts } from 'shared/utils/priceFormat'

const props = defineProps<{
  item: PriceWorkItem
  isAdmin: boolean
  searchQuery: string
}>()

const uiStore = usePriceUIStore()
const dataStore = usePriceDataStore()
const editStore = usePriceEditStore()

const isEditing = computed(() => editStore.editingItemId === props.item.id)

/**
 * Раскрыт ли блок с деталями / доп. работами.
 *
 * Кроме явного клика по названию блок держим раскрытым, пока открыта форма
 * добавления: иначе после `showAddDetail()` форма оказалась бы в свёрнутом
 * (max-height: 0, opacity: 0) блоке и выглядела бы как «ничего не произошло».
 */
const isSubItemsOpen = computed(
  () =>
    !!uiStore.openSubItems[props.item.id] ||
    editStore.showAddDetailForm === props.item.id ||
    editStore.showAddDopworkForm === props.item.id,
)

const hasNestedItems = computed(
  () =>
    (props.item.details?.length ?? 0) > 0 ||
    (props.item.dopworks?.length ?? 0) > 0,
)

/**
 * Можно ли раскрыть блок вложенных строк кликом по названию.
 *
 * ⚠️ Раньше условием был только `hasNestedItems`. В боевой БД таблицы
 * `price_item_details` и `price_additional_items` пусты (0 строк на всех трёх
 * разделах), поэтому у админа блок не раскрывался НИКОГДА, а кнопки
 * «+ деталь» / «+ доп. работа» живут именно в нём — добавить деталь через
 * интерфейс было невозможно. Теперь админ может раскрыть блок вручную,
 * даже если вложенных строк ещё нет.
 */
const isToggleable = computed(() => hasNestedItems.value || props.isAdmin)

/** Активен ли поиск: подсветку рендерим только под запрос (см. шаблон). */
const isSearching = computed(() => Boolean(props.searchQuery.trim()))

/**
 * Цена основной позиции.
 *
 * ⚠️ Раньше здесь было `Math.round(Number(item.price)) + ' ₽' + item.unit`,
 * из-за чего на странице появлялись «0 ₽ входит в стоимость», «30000 ₽ от» и
 * «180 ₽ м² +» — при том что markdown-версия той же страницы показывала
 * «включено в стоимость», «от 30 000 ₽» и «180 ₽/м² +». Теперь формат один
 * на HTML, `.md` и `llms.txt` (shared/utils/priceFormat.ts).
 */
const price = computed<PriceParts>(() =>
  formatPriceParts(props.item.price, props.item.unit),
)

/**
 * Цена вложенной строки. Единица у детали/доп. работы может быть не заполнена —
 * тогда берём единицу родительской позиции.
 */
const partsOf = (
  value: string | number,
  unit: string | null | undefined,
  fallbackUnit: string | null | undefined,
): PriceParts => formatPriceParts(value, unit || fallbackUnit || '')

const splitText = (text: string) => highlightText(text, props.searchQuery)
</script>

<style lang="scss" scoped>
@use '@/assets/styles/variables' as *;

span {
  color: unset;
}

/* ═══════════════════════════════════════════ */
/* ОСНОВНАЯ РАБОТА                             */
/* ═══════════════════════════════════════════ */
.work-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px;
  margin: 0;
  // border-radius: 8px;
  // transition: background 0.2s ease;
  border-bottom: 1px solid rgba(0, 0, 0, 0.05);
  
  &:hover {
    background: rgba(0, 195, 245, 0.04);
    border-bottom: 1px solid rgba(0, 0, 0, 0.2);
  }

  &__title-wrap {
    display: flex;
    align-items: center;
    gap: 10px;
    flex: 1;
    min-width: 0;
    margin: 0;
  }

  &__title {
    flex: 1;
    font-size: 0.92rem;
    color: $text-dark;
    line-height: 1.45;
    white-space: pre-wrap;
    display: flex;
    align-items: center;
    gap: 6px;

    &.is-clickable {
      cursor: pointer;
    }

    .highlight {
      background: linear-gradient(180deg, transparent 55%, rgba(0, 195, 245, 0.35) 55%);
      color: $text-dark;
      font-weight: 700;
      padding: 0 2px;
      border-radius: 2px;
    }

    @media (max-width: 768px) {
      font-size: 0.84rem;
    }
  }

  &__toggle {
    color: $blue;
    flex-shrink: 0;
    opacity: 0.7;
  }

  &__meta {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    flex-shrink: 0;
  }

  &__actions {
    display: flex;
    gap: 4px;
    margin-left: auto;
    flex-shrink: 0;
  }

  &__admin-add {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    width: 100%;
    padding-left: 34px;
  }

  &__nested {
    width: 100%;
    margin: 0;
    padding: 0;
    max-height: 0;
    overflow: hidden;
    opacity: 0;
    transition: max-height 0.35s ease, opacity 0.3s ease, padding 0.3s ease;

    &.is-open {
      max-height: 5000px;
      opacity: 1;
      padding: 10px 0 6px 34px;
    }
  }
}

/* Бейдж цены */
.price-badge {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  padding: 4px 10px;
  background: rgba(0, 195, 245, 0.09);
  border: 1px solid rgba(0, 195, 245, 0.2);
  border-radius: 8px;
  white-space: nowrap;

  &__value {
    font-weight: 600;
    color: $text-dark;
    font-size: 0.9rem;
    // font-variant-numeric: tabular-nums;

    @media (max-width: 768px) {
      font-size: 0.82rem;
    }
  }

  &__unit {
    color: $text-gray;
    font-size: 0.78rem;

    /* Подпись вместо цены: «бесплатно», «включено в стоимость».
       Раньше такие позиции рисовались как «0 ₽ <подпись>» — серым мелким
       шрифтом это читалось бы как единица измерения, поэтому подпись
       показываем обычным цветом и размером. */
    &--note {
      color: $text-dark;
      font-size: 0.82rem;
      font-weight: 500;
    }

    @media (max-width: 768px) {
      font-size: 0.72rem;
    }
  }

  &--sm {
    padding: 3px 8px;
    background: rgba(0, 0, 0, 0.04);
    border-color: rgba(0, 0, 0, 0.06);

    .price-badge__value {
      color: $text-dark;
      font-size: 0.82rem;
    }

    .price-badge__unit {
      font-size: 0.72rem;
    }
  }
}

/* Кнопка копирования */
.copy-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: none;
  background: transparent;
  color: rgba(0, 195, 245, 0.5);
  border-radius: 6px;
  cursor: pointer;
  flex-shrink: 0;
  transition: all 0.2s ease;

  &:hover {
    color: $blue;
    background: rgba(0, 195, 245, 0.1);
  }

  /**
   * Иконка — `<use>` на символ из `ui/PriceIconsSprite.vue`.
   *
   * Размер задаём в CSS, а не атрибутами width/height: в разметке 370 строк
   * каждый лишний атрибут — это ~15 Б × 370. Цвет (в т. ч. hover) приходит
   * из `currentColor` внутри самих символов, поэтому отдельное правило
   * для цвета иконки не нужно.
   */
  &__icon {
    display: block;
    width: 15px;
    height: 15px;
    flex-shrink: 0;
  }

  &--sm {
    width: 20px;
    height: 20px;

    .copy-btn__icon {
      width: 13px;
      height: 13px;
    }
  }
}

/* Иконочные кнопки */
.icon-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border: none;
  background: transparent;
  color: $text-gray;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    background: rgba(0, 195, 245, 0.12);
    color: $blue;
  }

  &--danger:hover {
    background: rgba(211, 47, 47, 0.1);
    color: #d32f2f;
  }
}

.item-sort-handle {
  cursor: grab;

  &:active {
    cursor: grabbing;
  }
}

/* ═══════════════════════════════════════════ */
/* ВЛОЖЕННЫЕ                                   */
/* ═══════════════════════════════════════════ */
.sub-items {
  padding: 0;
  margin: 0;

  &--dop {
    margin-top: 6px;
    padding-top: 10px;
    border-top: 1px dashed rgba(0, 0, 0, 0.08);
  }
}

.dop-work-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 6px;
  padding: 3px 10px;
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: $blue;
  background: rgba(0, 195, 245, 0.08);
  border-radius: 6px;
}

.sub-work-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 7px 4px;
  margin: 0;
  border-bottom: 1px solid rgba(0, 0, 0, 0.05);
  border-radius: 6px;
  transition: background 0.2s ease;

  &:hover {
    background: rgba(0, 195, 245, 0.03);
  }

  &:last-child {
    border-bottom: none;
  }

  &__title-wrap {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: 1;
    min-width: 0;
    margin: 0;
  }

  &__title {
    flex: 1;
    font-size: 0.86rem;
    color: #555;
    line-height: 1.4;
    display: flex;
    align-items: center;
    gap: 6px;

    strong {
      color: $text-dark;
      font-weight: 600;
    }

    @media (max-width: 768px) {
      font-size: 0.8rem;
    }
  }

  &__meta {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    flex-shrink: 0;
  }
}

/* ═══════════════════════════════════════════ */
/* ФОРМЫ / ИНПУТЫ                              */
/* ═══════════════════════════════════════════ */
.edit-input {
  padding: 5px 9px;
  border: 1.5px solid $blue;
  border-radius: 6px;
  font-size: 0.85rem;
  outline: none;
  box-shadow: 0 0 0 3px rgba(0, 195, 245, 0.1);
}

.edit-buttons {
  display: flex;
  gap: 8px;
  padding-left: 34px;
  width: 100%;

  button {
    padding: 5px 12px;
    font-size: 0.78rem;
    font-weight: 600;
    border-radius: 6px;
    cursor: pointer;
    border: none;

    &:first-child {
      background: $blue;
      color: #fff;
    }

    &:last-child {
      background: #eef0f3;
      color: #333;
    }
  }
}

.mini-dashed-btn {
  padding: 4px 10px;
  font-size: 0.72rem;
  font-weight: 600;
  border: 1.5px dashed rgba(0, 195, 245, 0.4);
  background: transparent;
  color: $blue;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    background: rgba(0, 195, 245, 0.08);
    border-color: $blue;
  }
}

.form--inline {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  width: 100%;
  padding: 8px;
  background: #fafbfc;
  border-radius: 8px;

  input {
    padding: 5px 9px;
    border: 1px solid $border-color;
    border-radius: 6px;
    font-size: 0.8rem;
    outline: none;

    &:focus {
      border-color: $blue;
    }
  }

  button {
    padding: 5px 12px;
    border: none;
    border-radius: 6px;
    cursor: pointer;
    font-size: 0.78rem;
    font-weight: 600;

    &:first-of-type {
      background: $blue;
      color: #fff;
    }
    &:last-of-type {
      background: #eef0f3;
      color: #333;
    }
  }
}
</style>