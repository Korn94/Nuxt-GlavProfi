<!-- app\components\Layout\Header\mobile\index.vue -->
<template>
  <div class="mobile-bottom-nav">
    <!-- Нижняя панель навигации -->
    <nav class="mobile-bar" aria-label="Мобильная навигация">
      <!-- ❄️ Новогодний декор панели: свечение у правого края + лента по верхней кромке.
           Удаление: этот блок + правила .ny-mobile-decor в <style>. -->
      <div class="ny-mobile-decor" aria-hidden="true" />

      <ul class="mobile-bar__list">
        <li class="mobile-bar__cell">
          <NuxtLink
            to="/"
            class="mobile-bar__item"
            :class="{ 'is-active': !isMenuOpen && isHomeActive }"
            @click="closeMenus(false)"
          >
            <span class="mobile-bar__icon"><Icon name="mdi:home" size="22" /></span>
            <span class="mobile-bar__label">Главная</span>
          </NuxtLink>
        </li>
        <li class="mobile-bar__cell">
          <NuxtLink
            to="/prices/otdelochnye-raboty"
            class="mobile-bar__item"
            :class="{ 'is-active': !isMenuOpen && isPriceRoute }"
            @click="closeMenus(false)"
          >
            <span class="mobile-bar__icon"><Icon name="mdi:tag" size="22" /></span>
            <span class="mobile-bar__label">Прайс-лист</span>
          </NuxtLink>
        </li>
        <li class="mobile-bar__cell">
          <a
            href="tel:+79109096947"
            class="mobile-bar__item"
            @click="closeMenus(false)"
          >
            <span class="mobile-bar__icon"><Icon name="mdi:phone" size="20" /></span>
            <span class="mobile-bar__label">Позвонить</span>
          </a>
        </li>
        <li class="mobile-bar__cell">
          <button
            ref="menuBtnRef"
            type="button"
            class="mobile-bar__item mobile-bar__item--burger"
            :class="{ 'is-active': isBurgerActive }"
            :aria-expanded="isMenuOpen"
            aria-controls="mobile-nav-sheet"
            aria-label="Меню"
            @click="toggleMenu"
          >
            <span class="burger-icon" :class="{ 'is-open': isMenuOpen }" aria-hidden="true">
              <span /><span /><span />
            </span>
            <span class="mobile-bar__label">Меню</span>
          </button>
        </li>
      </ul>
    </nav>
    <!-- Шторка «Меню» (Teleport в body, чтобы не зависеть от контейнера шапки) -->
    <Teleport to="body">
      <Transition name="sheet">
        <div
          v-if="isMenuOpen"
          id="mobile-nav-sheet"
          class="mobile-sheet"
          role="dialog"
          aria-modal="true"
          aria-label="Меню сайта"
        >
          <div class="mobile-sheet__backdrop" @click="closeMenus()" />

          <div
            ref="sheetRef"
            class="mobile-sheet__panel"
            @touchstart.passive="onSheetTouchStart"
            @touchmove="onSheetTouchMove"
            @touchend="onSheetTouchEnd"
            @touchcancel="onSheetTouchEnd"
          >
            <!-- ❄️ Новогодний декор меню: узор, лента и гирлянда -->
            <div class="ny-mobile-menu" aria-hidden="true">
              <svg class="ny-mobile-menu__pattern" focusable="false" aria-hidden="true">
                <defs>
                  <pattern id="ny-mobile-menu-pattern" width="120" height="120" patternUnits="userSpaceOnUse">
                    <g fill="none" stroke="#e53935" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
                      <g transform="translate(30 30)">
                        <path d="M0-13V13M-11.3-6.5L11.3 6.5M-11.3 6.5L11.3-6.5" />
                        <path d="M0-13l-3.4 3.4M0-13l3.4 3.4M0 13l-3.4-3.4M0 13l3.4-3.4" />
                        <path d="M0-13l-3.4 3.4M0-13l3.4 3.4M0 13l-3.4-3.4M0 13l3.4-3.4" transform="rotate(60)" />
                        <path d="M0-13l-3.4 3.4M0-13l3.4 3.4M0 13l-3.4-3.4M0 13l3.4-3.4" transform="rotate(120)" />
                        <circle r="2.6" />
                      </g>
                      <g transform="translate(92 84) scale(.62)">
                        <path d="M0-13V13M-11.3-6.5L11.3 6.5M-11.3 6.5L11.3-6.5" />
                        <circle r="3" />
                      </g>
                    </g>
                    <g fill="none" stroke="#fab702" stroke-width="1.5" stroke-linecap="round">
                      <path d="M14 72v7M10.5 75.5h7" />
                      <path d="M100 44v6M97 47h6" />
                    </g>
                    <g fill="#fab702">
                      <circle cx="46" cy="60" r="1.8" />
                      <circle cx="112" cy="106" r="1.7" />
                    </g>
                  </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#ny-mobile-menu-pattern)" />
              </svg>
              <div class="ny-mobile-menu__garland">
                <span
                  v-for="i in 8"
                  :key="i"
                  class="ny-mobile-menu__bulb"
                  :class="`ny-mobile-menu__bulb--c${(i - 1) % 3}`"
                  :style="{ animationDelay: `-${((i - 1) * 0.33).toFixed(2)}s` }"
                />
              </div>
            </div>

            <div class="mobile-sheet__handle" aria-hidden="true" />

            <header class="mobile-sheet__head">
              <div class="mobile-sheet__brand">
                <span class="mobile-sheet__logo">Глав<span>Профи</span></span>
                <span class="mobile-sheet__tagline">Ремонт и отделка коммерческих помещений</span>
              </div>
              <button
                ref="closeBtnRef"
                class="mobile-sheet__close"
                type="button"
                aria-label="Закрыть меню"
                @click="closeMenus()"
              >
                <Icon name="mdi:close" size="22" />
              </button>
            </header>

            <nav class="mobile-sheet__nav" aria-label="Основное меню">
              <ul>
                <li
                  v-for="(item, index) in navItems"
                  :key="item.to"
                  :style="{ animationDelay: `${index * 40}ms` }"
                >
                  <NuxtLink
                    :to="item.to"
                    class="mobile-sheet__link"
                    :class="{ 'is-active': item.active }"
                    :prefetch="item.prefetch !== false"
                    :aria-current="item.active ? 'page' : undefined"
                    @click="closeMenus(false)"
                  >
                    <span class="mobile-sheet__icon"><Icon :name="item.icon" size="20" /></span>
                    <span class="mobile-sheet__text">{{ item.label }}</span>
                    <Icon name="mdi:chevron-right" size="20" class="mobile-sheet__chevron" />
                  </NuxtLink>
                </li>
              </ul>
            </nav>

            <div class="mobile-sheet__foot">
              <a href="tel:+79109096947" class="mobile-sheet__call" @click="closeMenus(false)">
                <Icon name="mdi:phone" size="20" />
                <span>+7 910 909 69 47</span>
              </a>
              <div class="mobile-sheet__socials">
                <a
                  href="https://max.ru/u/f9LHodD0cOLfbBSpAeCwHBcJ83SJtKVj9mVKY7K8OLd6OwYB0gH6g3XE_Cs"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Наш Max"
                >
                  <img src="/icons/max-logo.svg" alt="MAX" width="20" height="20" loading="lazy" />
                </a>
                <a
                  href="tg://resolve?domain=glavprofii"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Наш Telegram"
                >
                  <Icon name="mdi:telegram" size="22" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick, onBeforeUnmount } from "vue";
import { useRoute } from "vue-router";

// Авторизован ли посетитель — приходит из LayoutHeader (useIsAuthenticated()).
// Используется только в navItems: пункт «Личный кабинет» в шторке «Меню».
// ⚠️ Файл без lang="ts" — объявление props runtime (не generic).
const props = defineProps({
  isAuthenticated: { type: Boolean, default: false },
});

const route = useRoute();

// Состояние шторки «Меню»
const isMenuOpen = ref(false);

// Ссылки на элементы для управления фокусом
const menuBtnRef = ref(null);
const sheetRef = ref(null);
const closeBtnRef = ref(null);

// Нужно ли вернуть фокус на кнопку «Меню» после закрытия
let restoreFocusOnClose = true;

// Сохранённое значение overflow у body до блокировки скролла
let prevBodyOverflow = "";

// Путь без hash/query и хвостового слэша ('/prices/plumbing/?x=1' → '/prices/plumbing').
// Hash в route.path не попадает, нормализация защищает от хвостовых слэшей и query.
const normalizePath = (path) => {
  const base = (path || "").split("#")[0].split("?")[0].trim();
  if (!base || base === "/") return "/";
  const withSlash = base.startsWith("/") ? base : `/${base}`;
  return withSlash.replace(/\/+$/, "") || "/";
};

// Совпадение пути с разделом по границе сегмента ('/prices-new' ≠ '/prices')
const matchesSection = (path, prefix) => path === prefix || path.startsWith(`${prefix}/`);

// Нормализованный путь текущего маршрута
const currentPath = computed(() => normalizePath(route.path));

// Проверка, является ли текущий маршрут частью /prices/
const isPriceRoute = computed(() => matchesSection(currentPath.value, "/prices"));

// Проверка, является ли текущий маршрут частью /projects (/projects и /projects/[slug])
const isProjectsRoute = computed(() => matchesSection(currentPath.value, "/projects"));

// Проверка, является ли текущий маршрут разделом «Услуги»:
// /remont-pomescheniy (+ страницы типов помещений) и /vidy-rabot/* —
// виды работ являются подстраницами раздела (их хлебные крошки ведут на /remont-pomescheniy).
const isServiceActive = computed(() => {
  return (
    matchesSection(currentPath.value, "/remont-pomescheniy") ||
    matchesSection(currentPath.value, "/vidy-rabot")
  );
});

// Проверка, является ли текущий маршрут главной страницей
const isHomeActive = computed(() => currentPath.value === "/");

// Проверка активности пункта «Отзывы» (якорь #feedback на главной)
const isFeedbackActive = computed(() => {
  return isHomeActive.value && route.hash === "#feedback";
});

// Пункты меню шторки.
// ⚠️ Файл без lang="ts" — без интерфейсов и аннотаций типов.
// prefetch: false у пункта — маршрут не префетчится (чанки кабинета на
// публичных страницах не грузим; в шаблоне: :prefetch="item.prefetch !== false").
const navItems = computed(() => {
  const items = [
    {
      to: "/",
      label: "Главная",
      icon: "mdi:home-outline",
      active: isHomeActive.value && !isFeedbackActive.value,
    },
    {
      to: "/remont-pomescheniy",
      label: "Услуги",
      icon: "mdi:briefcase-outline",
      active: isServiceActive.value,
    },
    {
      to: "/projects",
      label: "Портфолио",
      icon: "mdi:image-multiple-outline",
      active: isProjectsRoute.value,
    },
    {
      to: "/prices/otdelochnye-raboty",
      label: "Цены",
      icon: "mdi:tag-outline",
      active: isPriceRoute.value,
    },
    {
      to: "/#feedback",
      label: "Отзывы",
      icon: "mdi:star-outline",
      active: isFeedbackActive.value,
    },
    {
      to: "/about",
      label: "О нас",
      icon: "mdi:information-outline",
      active: matchesSection(currentPath.value, "/about"),
    },
    {
      to: "/contacts",
      label: "Контакты",
      icon: "mdi:map-marker-outline",
      active: matchesSection(currentPath.value, "/contacts"),
    },
  ];

  // 🔐 «Личный кабинет» — только авторизованным (флаг считает LayoutHeader
  // через useIsAuthenticated() → /api/me). Гостю вход доступен из подвала.
  // ⚠️ prefetch: false — иначе при открытии шторки подтягивались бы чанки кабинета.
  if (props.isAuthenticated) {
    items.push({
      to: "/cabinet",
      label: "Личный кабинет",
      icon: "mdi:view-dashboard-outline",
      active: matchesSection(currentPath.value, "/cabinet"),
      prefetch: false,
    });
  }

  return items;
});

// Активен ли пункт нижней панели («Главная» / «Прайс-лист»)
const hasBarSectionActive = computed(() => isHomeActive.value || isPriceRoute.value);

// Активен ли раздел, который живёт только в шторке (Услуги, Портфолио, О нас, Контакты…)
const hasSheetSectionActive = computed(() => navItems.value.some((item) => item.active));

// Кнопка «Меню» в нижней панели: активна, пока шторка открыта, и когда текущий
// раздел находится внутри шторки — иначе в нижней панели не подсвечено ничего
// и меню выглядит «потерявшимся» (например, на /remont-pomescheniy/ofisy).
const isBurgerActive = computed(() => {
  return isMenuOpen.value || (!hasBarSectionActive.value && hasSheetSectionActive.value);
});

// Открытие/закрытие шторки «Меню»
const toggleMenu = () => {
  isMenuOpen.value = !isMenuOpen.value;
};

// Закрытие шторки. restoreFocus=false — закрытие из-за перехода по ссылке:
// фокус не возвращаем на кнопку «Меню», чтобы не мешать навигации.
const closeMenus = (restoreFocus = true) => {
  if (!isMenuOpen.value) return;
  restoreFocusOnClose = restoreFocus;
  isMenuOpen.value = false;
};

// Смахивание шторки вниз для закрытия (touch-жест)
const DRAG_CLOSE_THRESHOLD = 90; // px
let touchStartY = 0;
let touchDeltaY = 0;
let isDraggingSheet = false;
let dragResetTimer = null;

const onSheetTouchStart = (event) => {
  const touch = event.touches[0];
  if (!touch) return;
  touchStartY = touch.clientY;
  touchDeltaY = 0;
  isDraggingSheet = false;
};

const onSheetTouchMove = (event) => {
  const touch = event.touches[0];
  if (!touch) return;

  const delta = touch.clientY - touchStartY;
  if (delta <= 0) {
    // Свайп вверх/в сторону — не мешаем нативному скроллу списка.
    return;
  }

  // Если список пунктов прокручен — сначала скроллим его, шторку не тянем.
  const nav = sheetRef.value?.querySelector(".mobile-sheet__nav");
  if (nav && nav.scrollTop > 0) return;

  isDraggingSheet = true;
  touchDeltaY = delta;

  // Блокируем «резиновый» скролл страницы под шторкой.
  event.preventDefault();

  if (sheetRef.value) {
    sheetRef.value.style.transition = "none";
    sheetRef.value.style.transform = `translateY(${delta}px)`;
  }
};

const onSheetTouchEnd = () => {
  const panel = sheetRef.value;
  if (!isDraggingSheet || !panel) {
    isDraggingSheet = false;
    return;
  }

  isDraggingSheet = false;
  const shouldClose = touchDeltaY >= DRAG_CLOSE_THRESHOLD;
  touchDeltaY = 0;

  if (shouldClose) {
    // Дотягиваем панель до низа и только потом убираем шторку из DOM.
    panel.style.transition = "transform 0.28s cubic-bezier(0.32, 0.72, 0, 1)";
    panel.style.transform = "translateY(100%)";
    dragResetTimer = window.setTimeout(() => {
      dragResetTimer = null;
      closeMenus();
    }, 220);
    return;
  }

  // Не дотянули до порога — плавно возвращаем панель на место.
  panel.style.transition = "transform 0.3s cubic-bezier(0.32, 0.72, 0, 1)";
  panel.style.transform = "translateY(0)";
  dragResetTimer = window.setTimeout(() => {
    dragResetTimer = null;
    if (sheetRef.value) {
      sheetRef.value.style.transition = "";
      sheetRef.value.style.transform = "";
    }
  }, 320);
};

// Блокировка скролла страницы, пока открыта шторка
const lockScroll = () => {
  if (!process.client) return;
  prevBodyOverflow = document.body.style.overflow;
  document.body.style.overflow = "hidden";
};

const unlockScroll = () => {
  if (!process.client) return;
  document.body.style.overflow = prevBodyOverflow;
};

// Закрытие по Esc и удержание фокуса внутри шторки (Tab)
const handleDocumentKeydown = (event) => {
  if (!isMenuOpen.value) return;

  if (event.key === "Escape") {
    event.preventDefault();
    closeMenus();
    return;
  }

  if (event.key !== "Tab") return;

  const panel = sheetRef.value;
  if (!panel) return;

  const focusable = panel.querySelectorAll(
    'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
  );
  if (!focusable.length) return;

  const first = focusable[0];
  const last = focusable[focusable.length - 1];

  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
};

watch(isMenuOpen, async (open) => {
  if (!process.client) return;

  if (open) {
    lockScroll();
    document.addEventListener("keydown", handleDocumentKeydown);
    await nextTick();
    closeBtnRef.value?.focus();
  } else {
    if (dragResetTimer !== null) {
      window.clearTimeout(dragResetTimer);
      dragResetTimer = null;
    }
    unlockScroll();
    document.removeEventListener("keydown", handleDocumentKeydown);
    if (restoreFocusOnClose) menuBtnRef.value?.focus();
  }
});

onBeforeUnmount(() => {
  if (dragResetTimer !== null) {
    window.clearTimeout(dragResetTimer);
    dragResetTimer = null;
  }
  if (!process.client) return;
  unlockScroll();
  document.removeEventListener("keydown", handleDocumentKeydown);
});

// Отслеживание изменения маршрута (включая hash — переход к «Отзывам» на главной):
// шторка закрывается при любом переходе.
watch(
  () => route.fullPath,
  () => {
    closeMenus(false);
  }
);
</script>

<style lang="scss" scoped>
.mobile-bottom-nav {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 300;
  padding: 0 12px calc(10px + env(safe-area-inset-bottom, 0px));
  // Прозрачные поля контейнера не перехватывают клики по странице.
  pointer-events: none;
}

// ========================================
// Нижняя панель (плавающая «стеклянная» капсула)
// ========================================
.mobile-bar {
  position: relative;
  z-index: 2;
  pointer-events: auto;
  overflow: hidden;
  border-radius: 14px;
  background: rgba(24, 25, 27, 0.70);
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  box-shadow:
    0 12px 32px rgba(0, 0, 0, 0.32),
    inset 0 1px 0 rgba(255, 255, 255, 0.06);

  &__list {
    position: relative;
    z-index: 2;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 4px;
    margin: 0;
    padding: 4px 6px 6px;
    list-style: none;
  }

  &__cell {
    display: flex;
    min-width: 0;
  }

  &__item {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    min-height: 52px;
    padding: 7px 4px;
    border: 0;
    border-radius: 10px;
    background: transparent;
    color: rgba(255, 255, 255, 0.72);
    font-family: "Comfortaa", sans-serif;
    font-size: 11px;
    font-weight: 600;
    line-height: 1;
    text-decoration: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    transition:
      color 0.2s ease,
      background-color 0.2s ease,
      transform 0.15s ease;

    &:active {
      transform: scale(0.94);
    }

    &:focus-visible {
      outline: 2px solid $blue;
      outline-offset: 1px;
    }

    // Акцентная градиентная подложка — только у активного раздела.
    &.is-active {
      background: $blue-gradient;
      color: #08222c;
      font-weight: 700;
      box-shadow: 0 6px 16px rgba(0, 195, 245, 0.28);

      .mobile-bar__icon {
        background: transparent;
        color: inherit;
        box-shadow: none;
      }
    }
  }

  &__icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    border-radius: 8px;
    transition:
      background-color 0.2s ease,
      color 0.2s ease,
      box-shadow 0.2s ease;
  }

  &__label {
    color: inherit;
    font-size: 11px;
    line-height: 1;
    white-space: nowrap;
  }
}

// Иконка «Меню»: три полоски → крестик
.burger-icon {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  width: 34px;
  height: 34px;
  border-radius: 8px;
  color: inherit;
  transition:
    background-color 0.2s ease,
    color 0.2s ease,
    box-shadow 0.2s ease;

  span {
    display: block;
    width: 18px;
    height: 2px;
    border-radius: 2px;
    background: currentColor;
    transition:
      transform 0.28s cubic-bezier(0.4, 0, 0.2, 1),
      opacity 0.2s ease;
  }

  &.is-open {
    // Активную подложку даёт родительский .mobile-bar__item.is-active.
    span:nth-child(1) {
      transform: translateY(6px) rotate(45deg);
    }

    span:nth-child(2) {
      opacity: 0;
      transform: scaleX(0.4);
    }

    span:nth-child(3) {
      transform: translateY(-6px) rotate(-45deg);
    }
  }
}

@media (hover: hover) {
  .mobile-bar__item:hover {
    background-color: rgba(255, 255, 255, 0.06);
    color: #fff;
  }

  .mobile-bar__item.is-active:hover {
    color: #08222c;
  }
}

// ========================================
// Шторка «Меню» (Teleport в body)
// ========================================
.mobile-sheet {
  position: fixed;
  inset: 0;
  z-index: 400;
  display: flex;
  align-items: flex-end;
  justify-content: center;

  &__backdrop {
    position: absolute;
    inset: 0;
    background: rgba(10, 12, 14, 0.38);
    -webkit-backdrop-filter: blur(6px);
    backdrop-filter: blur(6px);
  }

  &__panel {
    position: relative;
    z-index: 1;
    display: flex;
    flex-direction: column;
    width: 100%;
    max-width: 560px;
    max-height: calc(100vh - 48px);
    max-height: calc(100dvh - 48px);
    padding: 10px 18px calc(16px + env(safe-area-inset-bottom, 0px));
    border-radius: 16px 16px 0 0;
    // Полупрозрачный тёмный фон + blur: сквозь шторку видно размытый контент.
    background: rgba(24, 25, 27, 0.82);
    -webkit-backdrop-filter: blur(18px) saturate(120%);
    backdrop-filter: blur(18px) saturate(120%);
    border-top: 1px solid rgba(255, 255, 255, 0.08);
    color: $text-light;
    box-shadow: 0 -18px 48px rgba(0, 0, 0, 0.45);
    overflow: hidden;
  }

  &__handle {
    position: relative;
    z-index: 2;
    flex: 0 0 auto;
    width: 42px;
    height: 4px;
    margin: 0 auto 10px;
    border-radius: 4px;
    background: rgba(255, 255, 255, 0.22);
  }

  &__head {
    position: relative;
    z-index: 2;
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 0 2px 14px;
  }

  &__brand {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }

  &__logo {
    font-family: "Comfortaa", sans-serif;
    font-size: 19px;
    font-weight: 700;
    letter-spacing: -0.01em;
    line-height: 1.1;
    color: $text-light;

    span {
      color: $blue;
    }
  }

  &__tagline {
    font-family: "Rubik", sans-serif;
    font-size: 11px;
    line-height: 1.3;
    color: rgba(255, 255, 255, 0.55);
  }

  &__close {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    flex: 0 0 auto;
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.06);
    color: rgba(255, 255, 255, 0.85);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    transition:
      background-color 0.2s ease,
      color 0.2s ease,
      transform 0.15s ease;

    &:active {
      transform: scale(0.94);
    }

    &:hover {
      background: rgba(255, 255, 255, 0.12);
      color: #fff;
    }

    &:focus-visible {
      outline: 2px solid $blue;
      outline-offset: 2px;
    }
  }
}

.mobile-sheet {
  &__nav {
    position: relative;
    z-index: 2;
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding-right: 2px;

    ul {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      animation: mobile-sheet-item 0.38s cubic-bezier(0.32, 0.72, 0, 1) both;
    }
  }

  &__link {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 9px 12px;
    border-radius: 10px;
    color: rgba(255, 255, 255, 0.86);
    font-family: "Comfortaa", sans-serif;
    font-size: 15px;
    font-weight: 600;
    text-decoration: none;
    -webkit-tap-highlight-color: transparent;
    transition:
      background-color 0.2s ease,
      color 0.2s ease,
      transform 0.15s ease;

    &:active {
      transform: scale(0.98);
    }

    &:hover {
      background: rgba(255, 255, 255, 0.07);
      color: #fff;
    }

    &:focus-visible {
      outline: 2px solid $blue;
      outline-offset: 1px;
    }

    &.is-active {
      color: #fff;
      background: rgba(0, 195, 245, 0.14);
      box-shadow: inset 0 0 0 1px rgba(0, 195, 245, 0.22);

      .mobile-sheet__icon {
        background: rgba(0, 195, 245, 0.2);
        color: $blue;
      }

      .mobile-sheet__chevron {
        color: $blue;
      }
    }
  }

  &__icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    flex: 0 0 auto;
    border-radius: 9px;
    background: rgba(255, 255, 255, 0.07);
    color: rgba(255, 255, 255, 0.8);
    transition:
      background-color 0.2s ease,
      color 0.2s ease;
  }

  &__text {
    flex: 1 1 auto;
    min-width: 0;
  }

  &__chevron {
    flex: 0 0 auto;
    color: rgba(255, 255, 255, 0.28);
    transition: color 0.2s ease;
  }
}

.mobile-sheet {
  &__foot {
    position: relative;
    z-index: 2;
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    gap: 10px;
    margin-top: 12px;
    padding-top: 14px;
    border-top: 1px solid rgba(255, 255, 255, 0.08);
  }

  &__call {
    flex: 1 1 auto;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 48px;
    padding: 10px 14px;
    border-radius: 10px;
    background: $blue-gradient;
    color: #08222c;
    font-family: "Comfortaa", sans-serif;
    font-size: 15px;
    font-weight: 700;
    letter-spacing: 0.01em;
    text-decoration: none;
    white-space: nowrap;
    box-shadow: 0 8px 20px rgba(0, 195, 245, 0.3);
    -webkit-tap-highlight-color: transparent;
    transition:
      transform 0.15s ease,
      box-shadow 0.2s ease;

    &:active {
      transform: scale(0.97);
    }

    &:hover {
      color: #08222c;
    }

    &:focus-visible {
      outline: 2px solid #fff;
      outline-offset: 2px;
    }
  }

  &__socials {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: 0 0 auto;

    a {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 44px;
      height: 44px;
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.06);
      color: rgba(255, 255, 255, 0.85);
      -webkit-tap-highlight-color: transparent;
      transition:
        background-color 0.2s ease,
        color 0.2s ease,
        transform 0.15s ease;

      &:active {
        transform: scale(0.94);
      }

      &:hover {
        background: rgba(255, 255, 255, 0.12);
        color: #fff;
      }

      &:focus-visible {
        outline: 2px solid $blue;
        outline-offset: 2px;
      }
    }

    img {
      display: block;
      width: 20px;
      height: 20px;
    }
  }
}

// Анимация появления шторки: плавный выезд снизу + fade затемнения
.sheet-enter-active,
.sheet-leave-active {
  transition: opacity 0.28s ease;

  .mobile-sheet__panel {
    transition: transform 0.38s cubic-bezier(0.32, 0.72, 0, 1);
  }
}

.sheet-enter-from,
.sheet-leave-to {
  opacity: 0;

  .mobile-sheet__panel {
    transform: translateY(100%);
  }
}

@keyframes mobile-sheet-item {
  from {
    opacity: 0;
    transform: translateY(10px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
}

/* ❄️ Новогодний декор мобильной версии (временный).
   Удаление: блоки .ny-mobile-decor / .ny-mobile-menu в шаблоне и эти правила. */
.mobile-bottom-nav {
  .ny-mobile-decor {
    position: absolute;
    inset: 0;
    z-index: 1;
    pointer-events: none;
    overflow: hidden;
    -webkit-mask-image: linear-gradient(90deg, transparent 0%, rgba(0, 0, 0, 0.5) 35%, #000 70%);
    mask-image: linear-gradient(90deg, transparent 0%, rgba(0, 0, 0, 0.5) 35%, #000 70%);

    // Красно-золотая лента по верхней кромке нижнего меню.
    &::after {
      content: '';
      position: absolute;
      left: 0;
      right: 0;
      top: 0;
      z-index: 1;
      height: 2px;
      background: linear-gradient(
        90deg,
        transparent 0%,
        rgba(198, 40, 40, 0.95) 30%,
        rgba(250, 183, 2, 0.9) 75%,
        transparent 100%
      );
      opacity: 0.85;
    }
  }

  // Тёмная часть панели: мягкое красно-золотое свечение справа.
  .mobile-bar::before {
    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
    background:
      radial-gradient(90% 150% at 100% 0%, rgba(198, 40, 40, 0.42) 0%, transparent 62%),
      radial-gradient(70% 130% at 80% 0%, rgba(250, 183, 2, 0.2) 0%, transparent 58%);
  }
}

.ny-mobile-menu {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  overflow: hidden;
  -webkit-mask-image: linear-gradient(90deg, transparent 0%, rgba(0, 0, 0, 0.55) 40%, #000 75%);
  mask-image: linear-gradient(90deg, transparent 0%, rgba(0, 0, 0, 0.55) 40%, #000 75%);

  &__pattern {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    opacity: 0.38;
  }

  // Лента по верхней кромке меню-листа, с неё свисает гирлянда.
  &::after {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    top: 0;
    height: 2px;
    background: linear-gradient(
      90deg,
      transparent 0%,
      rgba(198, 40, 40, 0.95) 30%,
      rgba(250, 183, 2, 0.9) 75%,
      transparent 100%
    );
    opacity: 0.9;
  }

  &__garland {
    position: absolute;
    top: 2px;
    left: 0;
    right: 0;
    display: flex;
    justify-content: space-between;
    box-sizing: border-box;
    height: 10px;
    padding: 0 18px;
  }

  &__bulb {
    position: relative;
    width: 5px;
    height: 5px;
    margin-top: 5px;
    border-radius: 50%;
    background: #fab702;
    box-shadow: 0 0 7px 1px rgba(250, 183, 2, 0.85);
    animation: ny-mobile-twinkle 2.8s ease-in-out infinite;

    // Проводок от ленты к лампочке.
    &::before {
      content: '';
      position: absolute;
      left: 50%;
      bottom: 100%;
      width: 1px;
      height: 5px;
      margin-left: -0.5px;
      background: rgba(255, 255, 255, 0.4);
    }

    &--c1 {
      background: #7bd88f;
      box-shadow: 0 0 7px 1px rgba(123, 216, 143, 0.85);
    }

    &--c2 {
      background: #e53935;
      box-shadow: 0 0 7px 1px rgba(229, 57, 53, 0.85);
    }
  }
}

@keyframes ny-mobile-twinkle {
  0%,
  100% {
    opacity: 0.45;
    transform: scale(0.8);
  }

  50% {
    opacity: 1;
    transform: scale(1.15);
  }
}

@media (prefers-reduced-motion: reduce) {
  .ny-mobile-menu__bulb {
    animation: none;
    opacity: 0.8;
  }

  .mobile-sheet__nav li {
    animation: none;
  }

  .burger-icon span,
  .mobile-bar__item,
  .mobile-sheet__link,
  .mobile-sheet__close,
  .mobile-sheet__call,
  .mobile-sheet__socials a {
    transition: none;
  }

  .sheet-enter-active,
  .sheet-leave-active,
  .sheet-enter-active .mobile-sheet__panel,
  .sheet-leave-active .mobile-sheet__panel {
    transition: none;
  }
}
</style>
