<!-- app\components\pages\public\prices\index.vue -->
<template>
  <div class="price-page-wrapper">
    <!--
      SVG-спрайт иконок строк прайса: один раз на страницу и ВНЕ
      `:key="activeCategory"` (при смене категории контейнер пересоздаётся,
      а символы должны остаться в документе). Строки прайса ссылаются на них
      через <use href="#gp-i-copy"> — см. ui/PriceIconsSprite.vue.
    -->
    <PagesPublicPricesUiPriceIconsSprite />
    <div class="container" :key="activeCategory">
      <!-- ═══════════ HERO ═══════════ -->
      <header class="hero">
        <div class="hero__grid">
          <!-- ── Левая колонка: контент ── -->
          <div class="hero__content">
            <!--
              Бейдж: реальная дата последнего изменения прайса (максимум
              updated_at по дереву — категории, подкатегории, работы).
              Если даты нет, показываем год, а не выдуманное «сегодня».
            -->
            <div class="hero__badge">
              <span class="hero__badge-dot"></span>
              <Icon name="mdi:shield-check" size="15" class="green" />
              <span v-if="lastUpdatedLabel">
                {{ hero.badge.updatedPrefix }}
                <strong>{{ lastUpdatedLabel }}</strong>
              </span>
              <span v-else>
                {{ hero.badge.fallbackPrefix }}
                <strong>{{ currentYear }}</strong>
                {{ hero.badge.fallbackSuffix }}
              </span>
            </div>

            <h1 class="hero__title">
              {{ hero.h1.lead }}
              <span class="hero__accent">{{ hero.h1.accent }}</span>
              {{ hero.h1.tail }}
            </h1>

            <p class="hero__subtitle">
              {{ hero.subtitle }}
            </p>

            <ul class="hero__meta">
              <li
                v-for="chip in hero.chips"
                :key="chip.text"
                class="hero__meta-item"
              >
                <Icon :name="chip.icon" size="16" class="green" />
                <span>{{ chip.text }}</span>
              </li>
            </ul>
          </div>

          <!-- ── Правая колонка: bento-панель ── -->
          <div v-if="dataStore.works?.length" class="hero__bento">
            <div class="bento-tile bento-tile--primary">
              <Icon name="mdi:format-list-checks" size="18" />
              <span class="bento-tile__value">{{ totalItems }}</span>
              <span class="bento-tile__label">позиций</span>
            </div>

            <div class="bento-tile">
              <Icon name="mdi:shape-outline" size="22" />
              <span class="bento-tile__value">{{ dataStore.works.length }}</span>
              <span class="bento-tile__label">категорий</span>
            </div>

            <div class="bento-tile">
              <Icon name="mdi:folder-multiple-outline" size="18" />
              <span class="bento-tile__value">{{ totalSubcategories }}</span>
              <span class="bento-tile__label">подкатегорий</span>
            </div>
          </div>
        </div>
      </header>

      <!-- ═══════════ ОГЛАВЛЕНИЕ ═══════════ -->
      <!--
        ⚠️ Microdata (`itemscope`/`itemprop="itemListElement"`) из этого блока убрана.
        Разметка была валидной, но дублировала то, что теперь описывает JSON-LD
        страницы (usePriceSeo → ItemList категорий с якорями). Два источника правды
        об одном и том же списке поисковики сводят непредсказуемо, поэтому
        машиночитаемое описание осталось одно.
      -->
      <nav v-if="filteredWorks.length" class="toc" aria-label="Содержание прайса">
        <div class="toc__header">
          <Icon name="mdi:format-list-bulleted" size="18" />
          <span>{{ hero.tocTitle }}</span>

          <!--
            «Развернуть всё»: до этого весь прайс раскрывался только вручную —
            67 подкатегорий в «Отделочных работах» означали 67 кликов.
            Во время поиска кнопку не показываем: результаты принудительно
            раскрыты, и «Свернуть всё» вступило бы в конфликт с этим правилом.
          -->
          <div v-if="!uiStore.searchQuery.trim()" class="toc__actions">
            <button
              type="button"
              class="toc__toggle"
              :aria-expanded="allSubcategoriesOpen"
              @click="toggleAllSubcategories"
            >
              <Icon
                :name="allSubcategoriesOpen ? 'mdi:unfold-less-horizontal' : 'mdi:unfold-more-horizontal'"
                size="16"
              />
              <span>{{ allSubcategoriesOpen ? 'Свернуть всё' : 'Развернуть всё' }}</span>
            </button>
          </div>
        </div>
        <ul class="toc__list">
          <li
            v-for="(category, index) in filteredWorks"
            :key="'toc-' + category.id"
            class="toc__item"
          >
            <a :href="'#category-' + category.id" class="toc__link">
              <span class="toc__num">{{ String(index + 1).padStart(2, '0') }}</span>
              <span>{{ category.name }}</span>
            </a>
          </li>
        </ul>
      </nav>

      <!-- ═══════════ НАВИГАЦИЯ ═══════════ -->
      <PagesPublicPricesUiNavigation
        :categories="props.categories"
        :active-category="activeCategory"
      />

      <!-- ═══════════ ПРАЙС ═══════════ -->
      <div class="price-list">
        <!-- Поиск -->
        <PagesPublicPricesUiSearchBar
          v-model="uiStore.searchQuery"
          :label="hero.searchLabel"
          :placeholder="hero.searchPlaceholder"
          @clear="uiStore.clearSearch"
        />

        <!--
          Счётчик найденного: aria-live, чтобы скринридер озвучивал
          результат по мере ввода, а не только визуально.
        -->
        <p
          v-if="searchStatus"
          class="price-list__search-status"
          aria-live="polite"
        >
          {{ searchStatus }}
        </p>

        <!-- Админ-меню -->
        <div v-if="filteredWorks.length && isAdminMode" class="work-navigation">
          <div class="work-navigation__inner">
            <button
              :class="{ active: uiStore.activeWork === 'all' }"
              @click="uiStore.activeWork = 'all'"
            >
              Все работы
            </button>
            <button
              v-for="category in allWorks"
              :key="category.id"
              :class="{ active: uiStore.activeWork === category.id }"
              @click="uiStore.activeWork = category.id"
            >
              {{ category.title }}
            </button>
            <div class="add-category-button">
              <button @click="editStore.showAddCategory(currentPageId)">
                + Добавить категорию
              </button>
              <div v-if="editStore.showAddCategoryForm" class="form">
                <input
                  v-model="editStore.newCategory.name"
                  placeholder="Название категории"
                />
                <button @click="editStore.addCategory">Сохранить</button>
                <button @click="editStore.cancelAddCategory">Отмена</button>
              </div>
            </div>
          </div>
        </div>

        <!-- Индикатор загрузки -->
        <div v-if="dataStore.isLoading" class="price-list__loading">
          <Icon name="mdi:loading" size="32" class="spin" />
          <span>{{ hero.loadingText }}</span>
        </div>

        <!-- Ошибка -->
        <div v-if="dataStore.errorMessage" class="error-message">
          <Icon name="mdi:alert-circle-outline" size="20" />
          <span>{{ dataStore.errorMessage }}</span>
        </div>

        <!-- Контент -->
        <div v-if="!dataStore.isLoading && !dataStore.errorMessage">
          <PagesPublicPricesPriceCategory
            v-for="category in filteredWorks"
            :key="category.id"
            :category="category"
            :is-admin="isAdminMode"
            :search-query="uiStore.searchQuery"
          />

          <!--
            Пустой результат: не тупик. Пользователю, который искал работу,
            предлагаем позвонить/написать — иначе он уходит на другой сайт.
            Админу контакты не показываем: он и так в CRM.
          -->
          <div v-if="!filteredWorks.length" class="no-results">
            <Icon name="mdi:magnify-close" size="32" />
            <p>{{ emptyTitle }}</p>
            <span>{{ hero.emptyHint }}</span>
            <div v-if="!isAdminMode" class="no-results__contacts">
              <a :href="`tel:${COMPANY.phoneE164}`">
                <Icon name="mdi:phone-outline" size="15" />
                {{ COMPANY.phone }}
              </a>
              <a href="https://t.me/glavprofii" target="_blank" rel="noopener">
                <Icon name="mdi:send-outline" size="15" />
                Telegram
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- FAB админа -->
    <button
      v-if="dataStore.isAdmin"
      class="admin-toggle-fab"
      :class="{ 'is-active': isAdminMode }"
      :title="isAdminMode ? 'Скрыть кнопки редактирования' : 'Показать кнопки редактирования'"
      @click="uiStore.toggleAdminView"
    >
      <Icon
        :name="isAdminMode ? 'mdi:eye-off-outline' : 'mdi:eye-outline'"
        size="22"
      />
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { usePriceUIStore, usePriceDataStore, usePriceEditStore } from 'stores/price'
import type { PriceCategory } from 'stores/price/types'
import { buildPriceIndex, searchPriceIndex } from '~/utils/priceSearch'
import { COMPANY } from 'shared/constants/company'
import {
  formatPriceUpdatedDate,
  toTimestamp,
} from 'shared/utils/priceDates'
import {
  getCurrentYear,
  getPricesHeroContent,
} from '~/components/pages/public/prices/data/pricesContent'

const props = withDefaults(defineProps<{
  /**
   * `updatedAt` — дата последней правки самой страницы прайса (`price_pages`).
   * Нужна бейджу «Обновлено», см. `lastUpdated` ниже.
   */
  categories: Array<{ id: number; name: string; slug: string; updatedAt?: string | Date }>
  activeCategory: string
}>(), {
  categories: () => [],
  activeCategory: '',
})

const uiStore = usePriceUIStore()
const dataStore = usePriceDataStore()
const editStore = usePriceEditStore()

/** Тексты hero-блока (H1, подзаголовок, чипы, микрокопирайт) — по slug. */
const hero = computed(() => getPricesHeroContent(props.activeCategory))

/**
 * Год для бейджа «Актуально на … год».
 *
 * ⚠️ Считаем в setup (per-request на SSR), а не константой модуля:
 * см. `getCurrentYear()` в pricesContent.ts.
 */
const currentYear = getCurrentYear()

const isAdminMode = computed<boolean>(
  () => dataStore.isAdmin && uiStore.isAdminView,
)

const currentPageId = computed(() => {
  const page = props.categories.find(p => p.slug === props.activeCategory)
  return page?.id ?? 0
})

/**
 * Дата последнего изменения прайса — максимум `updated_at` по дереву
 * (категории → подкатегории → работы → детали / доп. работы) И по самой
 * странице `price_pages`.
 *
 * ⚠️ Раньше здесь был собственный обход дерева, причём БЕЗ `price_pages.updated_at`:
 * бейдж «Обновлено» мог не совпадать с `dateModified` в JSON-LD (usePriceSeo)
 * и с `lastmod` в sitemap.xml. Пользователь видел одну дату, робот — другую.
 * Теперь расчёт общий — shared/utils/priceDates.ts.
 *
 * Сама страница без дерева для бейджа по-прежнему не годится: правки работ
 * её `updated_at` не трогают (см. server/api/price/[entity]/[id].put.ts),
 * поэтому берём максимум из двух источников, а не дату страницы.
 *
 * ⚠️ Максимум по дереву — `dataStore.treeUpdatedAt`, а не обход `works`:
 * `updatedAt` узлов вырезается из payload (app/utils/pricePayload.ts), скаляр
 * считается на сервере до вырезания и гидратируется вместе со стором.
 */
const lastUpdated = computed<number>(() => {
  const page = props.categories.find(item => item.slug === props.activeCategory)

  return Math.max(
    dataStore.treeUpdatedAt,
    toTimestamp(page?.updatedAt),
  )
})

const lastUpdatedLabel = computed(() => formatPriceUpdatedDate(lastUpdated.value))

const allWorks = computed(() =>
  dataStore.works.map(category => ({ id: category.id, title: category.name })),
)

const totalSubcategories = computed(() =>
  dataStore.works.reduce((sum, c) => sum + (c.subcategories?.length ?? 0), 0),
)

const totalItems = computed(() =>
  dataStore.works.reduce(
    (sum, c) =>
      sum +
      (c.subcategories?.reduce((s, sub) => s + (sub.items?.length ?? 0), 0) ?? 0),
    0,
  ),
)

/**
 * ⚡ Поиск по прайсу — ЛЕНИВЫЙ.
 *
 * MiniSearch (~21 КБ gzip) и построение индекса запускаются только при первом
 * непустом запросе. Раньше индекс строился в `computed` при загрузке страницы,
 * а сама библиотека статически импортировалась в `utils/priceSearch.ts` и
 * попадала в `<link rel=modulepreload>` — её скачивали все посетители прайса,
 * включая тех, кто ничего не искал (на /prices/otdelochnye-raboty это
 * конкурировало за канал с preload шрифтов и задерживало LCP).
 *
 * `appliedQuery` — запрос, под который посчитан `matchedIds`. Пока идёт
 * загрузка чанка/построение индекса, фильтр не применяется: иначе на один
 * кадр показали бы пустой результат «Ничего не найдено».
 */
let indexPromise: ReturnType<typeof buildPriceIndex> | null = null
const matchedIds = ref<Set<number>>(new Set())
const appliedQuery = ref('')
const isSearchIndexLoading = ref(false)

const ensureSearchIndex = (): ReturnType<typeof buildPriceIndex> => {
  if (!indexPromise) {
    indexPromise = buildPriceIndex(dataStore.works ?? [])
  }
  return indexPromise
}

const filteredWorks = computed<PriceCategory[]>(() => {
  const query = uiStore.searchQuery.trim()
  let filtered: PriceCategory[] = dataStore.works ?? []

  if (isAdminMode.value && uiStore.activeWork !== 'all') {
    filtered = filtered.filter(category => category.id === uiStore.activeWork)
  }

  if (!query) return filtered

  // Индекс под этот запрос ещё строится — показываем список без фильтра,
  // чтобы не мигать «Ничего не найдено» до готовности выдачи.
  if (appliedQuery.value !== query) return filtered

  const matchedItemIds = matchedIds.value

  return filtered
    .map(category => {
      const filteredSubcategories = category.subcategories
        .map(subcategory => {
          const filteredItems = subcategory.items.filter(item =>
            matchedItemIds.has(item.id),
          )
          return { ...subcategory, items: filteredItems }
        })
        .filter(subcategory => subcategory.items.length > 0)

      if (filteredSubcategories.length > 0) {
        return { ...category, subcategories: filteredSubcategories }
      }
      return null
    })
    .filter((c): c is PriceCategory => c !== null)
})

/** Считает выдачу и раскрывает подкатегории с найденными позициями. */
const runSearch = async (query: string): Promise<void> => {
  isSearchIndexLoading.value = true
  try {
    const index = await ensureSearchIndex()

    // Пока грузили чанк, пользователь мог изменить запрос — результат уже не нужен.
    if (uiStore.searchQuery.trim() !== query) return

    matchedIds.value = new Set(searchPriceIndex(index, query))
    appliedQuery.value = query

    /**
     * ⚠️ Раскрытие подкатегорий — здесь, а не в отдельном `watch` на запрос:
     * `filteredWorks` теперь зависит от асинхронно посчитанного `matchedIds`,
     * и watcher по `searchQuery` успел бы отработать ДО появления результатов
     * (раскрыл бы все 67 подкатегорий вместо найденных).
     */
    const next: Record<number, boolean> = {}
    for (const category of filteredWorks.value) {
      for (const subcategory of category.subcategories) {
        if (subcategory.items.length > 0) next[subcategory.id] = true
      }
    }
    uiStore.openSubcategories = next
  } catch (error) {
    console.error('[prices] Не удалось выполнить поиск:', error)
  } finally {
    isSearchIndexLoading.value = false
  }
}

/**
 * `immediate: true` — запрос может быть непустым уже при монтировании
 * (возврат назад по истории): тогда индекс нужно построить сразу,
 * иначе список останется неотфильтрованным.
 */
watch(
  () => uiStore.searchQuery,
  (query) => {
    const normalized = query.trim()

    if (!normalized) {
      appliedQuery.value = ''
      matchedIds.value = new Set()
      return
    }

    void runSearch(normalized)
  },
  { immediate: true },
)

/**
 * Дерево прайса изменилось (правки админа) — индекс устарел.
 * Сбрасываем его и повторяем текущий поиск, если он активен.
 *
 * `deep: true` обязателен: правки элементов приходят как мутации вложенных
 * объектов (`works.value[i].subcategories[...]`), а не заменой массива.
 * Сам сброс дешёвый — индекс перестроится только при следующем поиске.
 */
watch(
  () => dataStore.works,
  () => {
    indexPromise = null
    const query = uiStore.searchQuery.trim()
    if (query) void runSearch(query)
  },
  { deep: true },
)

/** id всех подкатегорий, которые сейчас реально показаны (с учётом поиска). */
const allSubcategoryIds = computed(() =>
  filteredWorks.value.flatMap(category =>
    category.subcategories.map(subcategory => subcategory.id),
  ),
)

/** Все подкатегории раскрыты? От этого зависит подпись кнопки в оглавлении. */
const allSubcategoriesOpen = computed(() =>
  uiStore.areAllSubcategoriesOpen(allSubcategoryIds.value),
)

const toggleAllSubcategories = () => {
  if (allSubcategoriesOpen.value) {
    uiStore.closeAllSubcategories()
  } else {
    uiStore.openAllSubcategories(allSubcategoryIds.value)
  }
}

/**
 * Открытие подкатегории по якорю `#subcategory-<id>`.
 *
 * Зачем: подкатегории получили собственные id (`PriceSubcategory.vue`), на них
 * теперь можно ссылаться извне — из статей, из `/vidy-rabot/*`, из поиска.
 * Браузер прокручивает к `<details>` до гидратации (заголовок `<summary>` виден
 * и в свёрнутом виде), поэтому к моменту `onMounted` остаётся только раскрыть
 * блок — прокрутку не трогаем, чтобы не дёргать страницу.
 *
 * Один слушатель на всю страницу: вешать `hashchange` в каждой из 67 подкатегорий
 * было бы расточительно.
 */
const openSubcategoryFromHash = () => {
  const match = /^#subcategory-(\d+)$/.exec(window.location.hash)
  if (!match?.[1]) return
  uiStore.openSubcategory(Number(match[1]))
}

if (import.meta.client) {
  onMounted(() => {
    openSubcategoryFromHash()
    window.addEventListener('hashchange', openSubcategoryFromHash)
  })

  onUnmounted(() => {
    window.removeEventListener('hashchange', openSubcategoryFromHash)
  })
}

/** Сколько позиций реально видно с учётом поиска и админ-фильтра */
const filteredItemsCount = computed(() =>
  filteredWorks.value.reduce(
    (sum, category) =>
      sum +
      category.subcategories.reduce(
        (subSum, subcategory) => subSum + subcategory.items.length,
        0,
      ),
    0,
  ),
)

/**
 * Подпись под поиском; пустая строка, когда поиск не активен.
 *
 * Пока строится индекс (первый запрос), счётчик не показываем: он был бы
 * посчитан по неотфильтрованному списку и на секунду показывал «найдено 370»
 * независимо от запроса.
 */
const searchStatus = computed(() =>
  uiStore.searchQuery.trim() && !dataStore.isLoading && !isSearchIndexLoading.value
    ? hero.value.searchStatus(filteredItemsCount.value)
    : '',
)

const emptyTitle = computed(() =>
  uiStore.searchQuery.trim()
    ? hero.value.emptyTitle(uiStore.searchQuery.trim())
    : 'В прайсе пока нет позиций',
)
</script>

<style lang="scss" scoped>
@use '@/assets/styles/variables' as *;

.container {
  max-width: 1200px;
  margin: 0 auto 3em;
  border-radius: 5px;

  @media (max-width: 768px) {
    margin-top: 1em;
    padding: 0 0.5rem;
  }
}

/* ═══════════════════════════════════════════ */
/* HERO                                        */
/* ═══════════════════════════════════════════ */
.hero {
  position: relative;
  margin-bottom: 2.5em;
  padding: 2.5rem;
  border-radius: 28px;
  overflow: hidden;
  background:
    radial-gradient(80% 100% at 100% 0%, #f0f8ff 0%, transparent 60%),
    linear-gradient(180deg, #fbfcfd 0%, #ffffff 100%);
  border: 1px solid rgba(0, 0, 0, 0.06);
  box-shadow: 0 24px 60px -35px rgba(0, 60, 110, 0.35);

  @media (max-width: 900px) {
    padding: 1.8rem;
    border-radius: 22px;
  }

  @media (max-width: 600px) {
    padding: 1.4rem;
    border-radius: 18px;
  }

  /* Декоративное cyan-пятно в правом верхнем углу */
  &::before {
    content: '';
    position: absolute;
    top: -100px;
    right: -100px;
    width: 280px;
    height: 280px;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(0, 195, 245, 0.14), transparent 70%);
    pointer-events: none;
  }

  /* ── Grid: 2 колонки ── */
  &__grid {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
    gap: 2.5rem;
    align-items: center;

    @media (max-width: 900px) {
      grid-template-columns: 1fr;
      gap: 1.8rem;
    }
  }

  &__content {
    min-width: 0;
  }

  /* ── Бейдж ── */
  &__badge {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 6px 14px 6px 10px;
    background: #fff;
    border: 1px solid rgba(0, 195, 245, 0.35);
    border-radius: 50px;
    font-size: 0.74rem;
    font-weight: 600;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: $text-dark;
    margin-bottom: 1.4rem;
    box-shadow: 0 6px 18px -10px rgba(0, 195, 245, 0.6);

    svg {
      color: $blue;
    }

    strong {
      color: $red;
      font-weight: 800;
    }
  }

  &__badge-dot {
    position: relative;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: $blue;
    box-shadow: 0 0 0 3px rgba(0, 195, 245, 0.18);

    &::after {
      content: '';
      position: absolute;
      inset: -3px;
      border-radius: 50%;
      border: 1px solid rgba(0, 195, 245, 0.6);
      animation: hero-pulse 2.2s ease-out infinite;
    }
  }

  /* ── Заголовок ── */
  &__title {
    font-family: 'Rubik', sans-serif;
    font-size: clamp(1.8rem, 3.4vw, 2.8rem);
    /*
     * ⚠️ 800 → 700: файла Rubik-800 не существует, браузер всё равно брал
     * ближайший Bold. Явные 700 убирают неоднозначность выбора начертания
     * (и лишний повод для «синтеза» жирности).
     */
    font-weight: 700;
    line-height: 1.1;
    letter-spacing: -0.03em;
    color: $text-dark;
    margin: 0 0 1rem;
    max-width: 520px;

    @media (max-width: 900px) {
      max-width: none;
    }

    @media (max-width: 600px) {
      font-size: 1.55rem;
    }
  }

  &__accent {
    display: inline;
    background: $blue-gradient;
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
  }

  /* ── Подзаголовок ── */
  &__subtitle {
    font-size: 1rem;
    line-height: 1.65;
    color: $text-gray;
    max-width: 480px;
    margin: 0 0 1.6rem;
    /* Тексты в pricesContent.ts содержат \n — сохраняем перенос на две строки */
    white-space: pre-line;

    @media (max-width: 900px) {
      max-width: none;
    }

    @media (max-width: 600px) {
      font-size: 0.92rem;
    }
  }

  /* ── Meta-строка ── */
  &__meta {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 20px;
    list-style: none;
    padding: 0;
    margin: 0;
  }

  &__meta-item {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 0.82rem;
    font-weight: 500;
    color: $text-dark;

    svg {
      color: $green;
      flex-shrink: 0;
    }
  }

  /* ── Bento-панель ── */
  &__bento {
    display: grid;
    grid-template-columns: 1.15fr 1fr;
    grid-template-rows: 1fr 1fr;
    gap: 10px;
    padding: 12px;
    border-radius: 22px;
    background:
      radial-gradient(120% 100% at 100% 0%, rgba(0, 195, 245, 0.15), transparent 55%),
      linear-gradient(160deg, #0e1e30 0%, #0a1626 100%);
    border: 1px solid rgba(0, 195, 245, 0.22);
    box-shadow:
      0 1px 0 rgba(255, 255, 255, 0.06) inset,
      0 30px 60px -25px rgba(0, 60, 110, 0.65);
    min-height: 280px;

    @media (max-width: 600px) {
      grid-template-columns: 1fr 1fr;
      grid-template-rows: auto auto auto;
      min-height: 0;
      padding: 10px;
      border-radius: 18px;
    }
  }
}

/* ── Bento-плитки ── */
.bento-tile {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 8px;
  padding: 16px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.07);
  color: #fff;
  overflow: hidden;
  transition: all 0.25s ease;
  min-width: 0;

  svg {
    color: $blue;
    opacity: 0.85;
    flex-shrink: 0;
  }

  &__value {
    font-size: 1.75rem;
    font-weight: 800;
    line-height: 1;
    letter-spacing: -0.03em;
    color: #fff;
    font-variant-numeric: tabular-nums;
  }

  &__label {
    font-size: 0.68rem;
    color: rgba(255, 255, 255, 0.55);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    font-weight: 600;
  }

  /* Главная плитка — крупная, слева, на 2 ряда */
  &--primary {
    grid-row: span 2;
    justify-content: flex-end;
    background:
      radial-gradient(120% 100% at 20% 0%, rgba(0, 195, 245, 0.4), transparent 60%),
      rgba(0, 195, 245, 0.08);
    border-color: rgba(0, 195, 245, 0.4);

    svg {
      color: $blue-light;
      opacity: 1;
      position: absolute;
      top: 16px;
      left: 16px;
    }

    .bento-tile__value {
      font-size: 3rem;
      background: linear-gradient(135deg, #ffffff 0%, #9bfbff 100%);
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
    }

    .bento-tile__label {
      color: rgba(255, 255, 255, 0.7);
    }

    /* Пульсирующая точка в углу */
    &::after {
      content: '';
      position: absolute;
      top: 18px;
      right: 18px;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: $blue;
      box-shadow: 0 0 12px rgba(0, 195, 245, 0.9);
      animation: bento-blink 2s ease-in-out infinite;
    }

    @media (max-width: 600px) {
      grid-row: auto;
      grid-column: span 2;
      min-height: 130px;

      .bento-tile__value {
        font-size: 2.4rem;
      }
    }
  }

  /* Hover */
  &:hover {
    border-color: rgba(0, 195, 245, 0.6);
    background: rgba(0, 195, 245, 0.1);
    transform: translateY(-2px);
  }
}

/* ── Анимации ── */
@keyframes hero-pulse {
  0% {
    transform: scale(1);
    opacity: 0.9;
  }
  70% {
    transform: scale(1.9);
    opacity: 0;
  }
  100% {
    transform: scale(1.9);
    opacity: 0;
  }
}

@keyframes bento-blink {
  0%, 100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.4;
    transform: scale(0.85);
  }
}

/* ═══════════════════════════════════════════ */
/* TOC                                         */
/* ═══════════════════════════════════════════ */
.toc {
  margin-bottom: 2em;
  padding: 1.2em 1.5em;
  background: linear-gradient(180deg, #fbfcfd 0%, #f5f7fa 100%);
  border: 1px solid $border-color;
  border-radius: 14px;

  @media (max-width: 600px) {
    padding: 1em;
  }

  &__header {
    display: flex;
    align-items: center;
    gap: 8px;
    padding-bottom: 10px;
    margin-bottom: 10px;
    border-bottom: 1px dashed rgba(0, 195, 245, 0.3);
    font-weight: 700;
    font-size: 0.85rem;
    color: $text-dark;
    text-transform: uppercase;
    letter-spacing: 0.05em;

    svg {
      color: $blue;
    }
  }

  /* Кнопка «Развернуть всё / Свернуть всё» — прижата к правому краю заголовка */
  &__actions {
    margin-left: auto;
  }

  &__toggle {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 10px;
    border: 1px solid rgba(0, 195, 245, 0.35);
    border-radius: 50px;
    background: #fff;
    color: $text-gray;
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: none;
    cursor: pointer;
    transition: all 0.2s ease;

    svg {
      color: currentColor;
    }

    &:hover {
      color: $blue;
      border-color: $blue;
      background: rgba(0, 195, 245, 0.06);
    }

    &:focus-visible {
      outline: 2px solid $blue;
      outline-offset: 2px;
    }

    @media (max-width: 600px) {
      padding: 4px 8px;
      font-size: 0.68rem;
    }
  }

  &__list {
    list-style: none;
    padding: 0;
    margin: 0;

    column-width: 400px;
    column-gap: 24px;
  }

  &__item {
    break-inside: avoid;
    margin-bottom: 6px;
    display: block;
  }

  &__link {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 12px;
    border-radius: 8px;
    color: $text-dark;
    font-size: 0.9rem;
    transition: all 0.2s ease;
    border: 1px solid transparent;
    text-decoration: none;

    &:hover {
      background: #fff;
      border-color: rgba(0, 195, 245, 0.3);
      color: $blue;
      transform: translateX(3px);
    }
  }

  &__num {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 26px;
    height: 22px;
    padding: 0 6px;
    background: rgba(0, 195, 245, 0.1);
    color: $blue;
    font-size: 0.72rem;
    font-weight: 700;
    border-radius: 6px;
    font-variant-numeric: tabular-nums;
  }
}

/* ═══════════════════════════════════════════ */
/* АДМИН-НАВИГАЦИЯ                             */
/* ═══════════════════════════════════════════ */
.work-navigation {
  width: 100%;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  margin-bottom: 20px;
  white-space: nowrap;

  &::-webkit-scrollbar {
    height: 6px;
  }
  &::-webkit-scrollbar-thumb {
    background: #ccc;
    border-radius: 3px;
  }
  scrollbar-width: thin;
  scrollbar-color: #ccc transparent;

  &__inner {
    display: inline-flex;
    gap: 8px;
    padding: 8px 0;
  }

  button {
    flex-shrink: 0;
    padding: 8px 16px;
    cursor: pointer;
    background: #fff;
    color: $text-dark;
    border: 1px solid $border-color;
    border-radius: 8px;
    font-weight: 600;
    font-size: 0.85rem;
    transition: all 0.2s ease;

    &.active,
    &:hover {
      background: $blue;
      color: #fff;
      border-color: $blue;
      box-shadow: 0 4px 12px rgba(0, 195, 245, 0.3);
    }
  }
}

.add-category-button {
  margin-left: 8px;

  > button {
    border-style: dashed;
    color: $blue;
    border-color: rgba(0, 195, 245, 0.5);

    &:hover {
      background: rgba(0, 195, 245, 0.08);
      color: $blue;
      box-shadow: none;
    }
  }
}

/* ═══════════════════════════════════════════ */
/* ПРАЙС-ЛИСТ                                  */
/* ═══════════════════════════════════════════ */
.price-list {
  border: 1px solid $border-color;
  border-radius: 16px;
  padding: 24px;
  background: #fff;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.05);

  @media (max-width: 768px) {
    padding: 14px;
    border-radius: 12px;
  }
}

.error-message {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 30px 20px;
  margin: 1em 0;
  color: #d32f2f;
  background: rgba(211, 47, 47, 0.06);
  border-radius: 10px;
  font-weight: 600;
}

.no-results {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 50px 20px;
  text-align: center;
  color: $text-gray;

  svg {
    color: rgba(0, 195, 245, 0.4);
    margin-bottom: 6px;
  }

  p {
    font-weight: 600;
    color: $text-dark;
    margin: 0;
    font-size: 1rem;
  }

  span {
    font-size: 0.85rem;
  }

  /* Контакты в пустом результате — чтобы поиск не заканчивался тупиком */
  &__contacts {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 10px 18px;
    margin-top: 12px;

    a {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 8px 16px;
      font-size: 0.85rem;
      font-weight: 600;
      color: $blue;
      text-decoration: none;
      background: #fff;
      border: 1px solid rgba(0, 195, 245, 0.45);
      border-radius: 50px;
      transition: all 0.2s ease;

      &:hover {
        color: #fff;
        background: $blue;
        border-color: $blue;
        box-shadow: 0 6px 18px rgba(0, 195, 245, 0.3);
      }

      svg {
        margin: 0;
        color: inherit;
        opacity: 0.9;
      }
    }
  }
}

/* Счётчик результатов поиска (aria-live) */
.price-list__search-status {
  margin: -8px 0 16px;
  font-size: 0.85rem;
  font-weight: 600;
  color: $text-gray;

  @media (max-width: 600px) {
    margin: -4px 0 12px;
  }
}

/* ═══════════════════════════════════════════ */
/* LOADING                                     */
/* ═══════════════════════════════════════════ */
.price-list__loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 60px 20px;
  color: $blue;

  span {
    font-size: 0.95rem;
    font-weight: 600;
    color: $text-gray;
  }
}

.spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}

/* ═══════════════════════════════════════════ */
/* ФОРМА                                       */
/* ═══════════════════════════════════════════ */
.form {
  margin-top: 10px;
  display: flex;
  gap: 10px;
  flex-wrap: wrap;

  input {
    padding: 8px 12px;
    border: 1px solid $border-color;
    border-radius: 6px;
  }

  button {
    padding: 8px 14px;
    border: none;
    border-radius: 6px;
    cursor: pointer;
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

.price-page-wrapper {
  width: 100%;
}

/* ═══════════════════════════════════════════ */
/* FAB                                         */
/* ═══════════════════════════════════════════ */
.admin-toggle-fab {
  position: fixed;
  bottom: 24px;
  right: 24px;
  z-index: 1000;

  display: flex;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  border: none;
  border-radius: 50%;
  cursor: pointer;

  background: #fff;
  color: $text-dark;
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.15);

  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);

  &:hover {
    transform: translateY(-3px) scale(1.05);
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.2);
  }

  &.is-active {
    background: linear-gradient(135deg, #00c3f5, #00a3d3);
    color: #fff;
    box-shadow: 0 6px 20px rgba(0, 195, 245, 0.4);

    &:hover {
      box-shadow: 0 10px 30px rgba(0, 195, 245, 0.5);
    }
  }

  @media (max-width: 600px) {
    bottom: 16px;
    right: 16px;
    width: 48px;
    height: 48px;
  }
}
</style>