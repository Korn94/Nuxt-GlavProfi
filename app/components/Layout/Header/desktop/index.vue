<!-- app\components\Layout\Header\desktop\index.vue -->
<template>
  <header :class="{ scrolled: isScrolled, home: isHomePage }">
    <!-- ❄️ Новогодний декор: красный узор в правой части шапки (только ПК).
         Удаление: этот блок + правила .ny-decor в <style>. -->
    <div class="ny-decor" aria-hidden="true">
      <svg class="ny-decor__pattern" focusable="false" aria-hidden="true">
        <defs>
          <pattern id="ny-header-pattern" width="120" height="120" patternUnits="userSpaceOnUse">
            <!-- Снежинки -->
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
                <path d="M0-13l-3.4 3.4M0-13l3.4 3.4M0 13l-3.4-3.4M0 13l3.4-3.4" />
                <path d="M0-13l-3.4 3.4M0-13l3.4 3.4M0 13l-3.4-3.4M0 13l3.4-3.4" transform="rotate(60)" />
                <path d="M0-13l-3.4 3.4M0-13l3.4 3.4M0 13l-3.4-3.4M0 13l3.4-3.4" transform="rotate(120)" />
              </g>
              <g transform="translate(76 14) scale(.42)">
                <path d="M0-13V13M-11.3-6.5L11.3 6.5M-11.3 6.5L11.3-6.5" />
                <circle r="3" />
              </g>
            </g>
            <!-- Золотые искры -->
            <g fill="none" stroke="#fab702" stroke-width="1.5" stroke-linecap="round">
              <path d="M14 72v7M10.5 75.5h7" />
              <path d="M100 44v6M97 47h6" />
              <path d="M58 104v5M55.5 106.5h5" />
            </g>
            <g fill="#fab702">
              <circle cx="46" cy="60" r="1.8" />
              <circle cx="112" cy="106" r="1.7" />
              <circle cx="8" cy="18" r="1.5" />
            </g>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#ny-header-pattern)" />
      </svg>
      <!-- Мерцающие искры поверх узора -->
      <div class="ny-decor__sparkles" aria-hidden="true">
        <span
          v-for="i in 7"
          :key="i"
          class="ny-decor__sparkle"
          :style="{ animationDelay: `-${(i * 0.47).toFixed(2)}s` }"
        />
      </div>
    </div>
    <!-- ❄️ Гирлянда: лампочки свисают с новогодней ленты под шапкой -->
    <div class="ny-garland" aria-hidden="true">
      <span
        v-for="i in 12"
        :key="i"
        class="ny-garland__bulb"
        :class="`ny-garland__bulb--c${(i - 1) % 3}`"
        :style="{ animationDelay: `-${((i - 1) * 0.31).toFixed(2)}s` }"
      />
    </div>
    <div class="container">
      <div class="logo">
        <NuxtLink to="/">
          <p><span>Г</span>лав<span>П</span>рофи</p>
        </NuxtLink>
      </div>
      <nav>
        <ul>
          <li>
            <nuxt-link
              to="/"
              :class="{ active: isHomeActive }"
              @click.prevent="navigateTo('/')"
            >
              Главная
            </nuxt-link>
          </li>
          <li>
            <nuxt-link
              to="/projects"
              :class="{ active: isProjectsActive }"
              @click.prevent="navigateTo('/projects')"
            >
              Портфолио
            </nuxt-link>
          </li>
          <li>
            <nuxt-link
              to="/remont-pomescheniy"
              :class="{ active: isServiceActive }"
              @click.prevent="navigateTo('/remont-pomescheniy')"
            >
              Услуги
            </nuxt-link>
          </li>
          <li>
            <nuxt-link
              to="/prices/otdelochnye-raboty"
              :class="{ active: isPriceRoute || isPricesSectionActive }"
              @click.prevent="navigateTo('/prices/otdelochnye-raboty')"
            >
              Цены
            </nuxt-link>
          </li>
          <li>
            <nuxt-link
            to="/about"
            :class="{ active: matchesSection(currentPath, '/about') }"
            @click.prevent="navigateTo('/about')"
            >
            О нас
          </nuxt-link>
        </li>
        <li>
          <nuxt-link
            to="/#feedback"
            :class="{ active: isFeedbackActive }"
            @click.prevent="navigateTo('/#feedback')"
          >
            Отзывы
          </nuxt-link>
        </li>
        <li>
          <nuxt-link
            to="/contacts"
            :class="{ active: matchesSection(currentPath, '/contacts') }"
            @click.prevent="navigateTo('/contacts')"
          >
            Контакты
          </nuxt-link>
        </li>
        <!-- 🔐 «Кабинет» — только авторизованным (флаг считает LayoutHeader
             через useIsAuthenticated() → /api/me). Гостю вход доступен из подвала.
             ⚠️ :prefetch="false" — иначе в простое на публичных страницах
             подтягивались бы чанки кабинета (тот же приём, что у «Войти» в подвале). -->
        <li v-if="isAuthenticated">
          <nuxt-link
            to="/cabinet"
            :prefetch="false"
            :class="{ active: matchesSection(currentPath, '/cabinet') }"
            @click.prevent="navigateTo('/cabinet')"
          >
            Кабинет
          </nuxt-link>
        </li>
        </ul>
      </nav>
      <div class="phone-box">
        <p class="txt-phone">Звоните Пн-Вс с 9:00 до 21:00</p>
        <p class="phone" @click="copyPhoneNumber">+7 910 909 69 47</p>
      </div>
    </div>
    <!-- Попап уведомлений рендерится глобально в app.vue (<UiNotificationsContainer />) —
         здесь дубль убран, чтобы уведомления не появлялись дважды -->
  </header>
</template>

<script setup>
import { useRoute, useRouter } from "vue-router";
import { ref, computed, onMounted, onBeforeUnmount } from "vue";
import { useCopyFeedback } from "~/composables/useCopyFeedback";
import { trackVisitorEvent } from "~/composables/useVisitorTracker";

// Авторизован ли посетитель — приходит из LayoutHeader (useIsAuthenticated()).
// Используется только в шаблоне: пункт «Кабинет» в меню.
// ⚠️ Файл без lang="ts" — объявление props runtime (не generic).
defineProps({
  isAuthenticated: { type: Boolean, default: false },
});

const route = useRoute();
const router = useRouter();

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

// Проверка, является ли текущий маршрут главной страницей
const isHomePage = computed(() => {
  return currentPath.value === "/";
});

// Состояние для скролла
const isScrolled = ref(false);

// Проверка, является ли текущий маршрут частью /prices/ (любая категория прайса)
const isPriceRoute = computed(() => matchesSection(currentPath.value, "/prices"));

// Проверка, является ли текущий маршрут частью /projects (/projects и /projects/[slug])
const isProjectsActive = computed(() => matchesSection(currentPath.value, "/projects"));

// Проверка, является ли текущий маршрут разделом «Услуги»:
// /remont-pomescheniy (+ страницы типов помещений: /remont-pomescheniy/banki …) и
// /vidy-rabot/* — виды работ являются подстраницами раздела (их хлебные крошки
// ведут на /remont-pomescheniy).
const isServiceActive = computed(() => {
  return (
    matchesSection(currentPath.value, "/remont-pomescheniy") ||
    matchesSection(currentPath.value, "/vidy-rabot")
  );
});

// Проверка активности пункта «Отзывы» (якорь #feedback на главной)
const isFeedbackActive = computed(() => {
  return isHomePage.value && route.hash === "#feedback";
});

// Пункт «Главная» активен на главной, кроме позиции «Отзывы» (#feedback)
const isHomeActive = computed(() => isHomePage.value && !isFeedbackActive.value);

// Состояние для активности кнопки "Цены" (секция #prices на главной при прокрутке)
const isPricesActive = ref(false);

// Секция #prices на главной: флаг живёт только на главной — иначе после ухода
// со страницы он остался бы «залипшим» и подсвечивал «Цены» на других разделах.
const isPricesSectionActive = computed(() => isHomePage.value && isPricesActive.value);

// Обработчик прокрутки для выделения активного раздела
const handleScroll = () => {
  // Логика для фона при прокрутке
  isScrolled.value = window.scrollY > 50;

  // Логика для активности кнопки "Цены"
  if (isHomePage.value) {
    const pricesSection = document.getElementById("prices");
    if (pricesSection) {
      const rect = pricesSection.getBoundingClientRect();
      isPricesActive.value = rect.top <= 50 && rect.bottom >= 50;
    }
  }
};

// Навигация по ссылкам
const navigateTo = (path) => {
  router.push(path);
};

// Копирование номера телефона.
// ⚠️ Уведомление обязательно: без него клик по номеру в шапке ПК выглядел
// «мёртвым» (номер копировался, но пользователь об этом не узнавал).
const { copy: copyWithNotification } = useCopyFeedback();

const copyPhoneNumber = () => {
  const phoneNumber = "+79109096947";
  trackVisitorEvent('copy_phone', { source: 'header' })
  copyWithNotification(phoneNumber, 'Телефон скопирован');
};

// Добавление обработчика прокрутки
onMounted(() => {
  window.addEventListener("scroll", handleScroll);
});

// Удаление обработчика прокрутки
onBeforeUnmount(() => {
  window.removeEventListener("scroll", handleScroll);
});
</script>

<style lang="scss" scoped>
header {
  position: fixed;
  top: 0;
  width: 100%;
  transition: background-color 0.3s ease, box-shadow 0.3s ease;
  z-index: 100;

  // Начальный фон для главной страницы
  &.home {
    background-color: transparent; // Прозрачный фон для главной страницы
  }

  // Начальный фон для всех остальных страниц
  &:not(.home) {
    background-color: $background-dark;
  }

  // ТЕМПОРАРНО: шапка при прокрутке остаётся тёмной, а не становится белой —
  // белый фон мешал новогоднему декору (узору и гирлянде).
  &.scrolled {
    background-color: $background-dark;
    box-shadow: 0 2px 5px rgba(0, 0, 0, 0.1);
  }

  p,
  nav ul li a,
  .phone p {
    color: $text-light;
    margin-bottom: unset;
  }

  // ❄️ Новогодний декор (временный, только ПК): узор-фон правой части шапки.
  // Слой лежит под контентом (.container выше по z-index), маска растворяет
  // узор к центру шапки, поэтому ссылки и телефон остаются читаемыми.
  .ny-decor {
    position: absolute;
    top: 0;
    right: 0;
    height: 100%;
    width: clamp(360px, 54vw, 860px);
    z-index: 0;
    pointer-events: none;
    overflow: hidden;
    -webkit-mask-image: linear-gradient(90deg, transparent 0%, rgba(0, 0, 0, 0.5) 30%, #000 68%);
    mask-image: linear-gradient(90deg, transparent 0%, rgba(0, 0, 0, 0.5) 30%, #000 68%);

    // Мягкое красное свечение у правого края — «подложка» под узором.
    &::before {
      content: '';
      position: absolute;
      inset: 0;
      background: radial-gradient(120% 160% at 100% 50%, rgba(198, 40, 40, 0.35) 0%, transparent 68%);
      transition: opacity 0.3s ease;
    }

    &__pattern {
      position: absolute;
      inset: 0;
      display: block;
      width: 100%;
      height: 100%;
      opacity: 0.45;
      transition: opacity 0.3s ease;
    }

    &__sparkles {
      position: absolute;
      inset: 0;
      pointer-events: none;
    }

    // Мерцающие звёздочки-искры поверх снежинок.
    &__sparkle {
      position: absolute;
      width: 7px;
      height: 7px;
      color: #fab702;
      opacity: 0.7;
      animation: ny-sparkle 3.6s ease-in-out infinite;

      &::before,
      &::after {
        content: '';
        position: absolute;
        left: 50%;
        top: 0;
        width: 1px;
        height: 100%;
        margin-left: -0.5px;
        border-radius: 1px;
        background: currentColor;
      }

      &::after {
        transform: rotate(90deg);
      }

      &:nth-child(1) {
        left: 24%;
        top: 16%;
      }

      &:nth-child(2) {
        left: 35%;
        top: 62%;
      }

      &:nth-child(3) {
        left: 47%;
        top: 28%;
      }

      &:nth-child(4) {
        left: 58%;
        top: 68%;
      }

      &:nth-child(5) {
        left: 70%;
        top: 22%;
      }

      &:nth-child(6) {
        left: 82%;
        top: 56%;
      }

      &:nth-child(7) {
        left: 92%;
        top: 34%;
      }
    }

    // Тонкая новогодняя лента по нижней кромке правой части шапки.
    &::after {
      content: '';
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      height: 2px;
      background: linear-gradient(
        90deg,
        transparent 0%,
        rgba(198, 40, 40, 0.95) 30%,
        rgba(250, 183, 2, 0.9) 75%,
        transparent 100%
      );
      opacity: 0.8;
      transition: opacity 0.3s ease;
    }

  }

  // ❄️ Гирлянда: свисает с новогодней ленты под шапкой (вне .ny-decor — у него overflow: hidden).
  .ny-garland {
    position: absolute;
    top: 100%;
    right: 0;
    z-index: 0;
    display: flex;
    justify-content: space-between;
    box-sizing: border-box;
    width: clamp(360px, 54vw, 860px);
    height: 10px;
    padding: 0 12px 0 8%;
    pointer-events: none;
    color: rgba(255, 255, 255, 0.4);
    -webkit-mask-image: linear-gradient(90deg, transparent 0%, rgba(0, 0, 0, 0.5) 30%, #000 68%);
    mask-image: linear-gradient(90deg, transparent 0%, rgba(0, 0, 0, 0.5) 30%, #000 68%);

    // Лампочки на коротких проводках, свисают с ленты.
    &__bulb {
      position: relative;
      width: 5px;
      height: 5px;
      margin-top: 2px;
      border-radius: 50%;
      background: #fab702;
      box-shadow: 0 0 7px 1px rgba(250, 183, 2, 0.85);
      animation: ny-garland-twinkle 2.8s ease-in-out infinite;

      // Проводок от ленты к лампочке.
      &::before {
        content: '';
        position: absolute;
        left: 50%;
        bottom: 100%;
        width: 1px;
        height: 5px;
        margin-left: -0.5px;
        background: currentColor;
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

  @keyframes ny-garland-twinkle {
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

  @keyframes ny-sparkle {
    0%,
    100% {
      opacity: 0.2;
      transform: scale(0.7);
    }

    50% {
      opacity: 1;
      transform: scale(1.15);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .ny-garland__bulb {
      animation: none;
      opacity: 0.8;
    }

    .ny-decor__sparkle {
      animation: none;
    }
  }

  // На прозрачной шапке главной узор немного бледнее, на белой после скролла — тише.
  &.home .ny-decor__pattern {
    opacity: 0.4;
  }

  &.home .ny-decor::before {
    opacity: 0.85;
  }

  nav ul {
    display: flex;
    gap: 20px;

    li {
      position: relative;

      a {
        text-decoration: none;
        font-family: "Comfortaa", sans-serif;
        font-size: 14px;
        font-weight: 900;
        color: $text-light;
        transition: color 0.3s;

        &:hover {
          color: #00c3f5;
        }

        &.active {
          color: #00c3f5;
        }
      }

      &.dropdown {
        position: relative;

        > a {
          display: flex;
          align-items: center;
          gap: 6px;
          font-family: "Comfortaa", sans-serif;
          font-weight: 900;
          font-size: 16px;
          /* color: #fff; */
          transition: color 0.3s ease;

          &:hover,
          &.active {
            color: $blue;
          }

          &::after {
            content: '⮟';
            font-size: 10px;
            color: $color-dark;
            transition: transform 0.3s ease;
          }
        }

        &:hover > a::after {
          transform: rotate(180deg);
        }

        .dropdown-menu {
          display: none;
          position: absolute;
          top: 100%;
          left: 50%;
          transform: translateX(-50%);
          width: 420px;
          background: $background-light;
          border-radius: 12px;
          box-shadow: 0 10px 30px $shadow-color;
          overflow: hidden;
          opacity: 0;
          visibility: hidden;
          pointer-events: none;
          transition: all 0.3s ease;

          // Анимация появления
          @keyframes dropdownSlideDown {
            from {
              opacity: 0;
              transform: translateX(-50%) translateY(-10px);
            }
            to {
              opacity: 1;
              transform: translateX(-50%) translateY(0);
            }
          }

          li {
            list-style: none;

            a {
              display: flex;
              align-items: center;
              gap: 12px;
              padding: 14px 20px;
              color: #111;
              text-decoration: none;
              font-size: 15px;
              font-weight: 600;
              transition: all 0.2s ease;

              &:hover {
                background: $border-color;
                /* color: #00a8d9; */
                transform: translateX(6px);
              }

              &.active {
                background: linear-gradient(90deg, #fff, #d0f4fb);
                font-weight: 700;
                background-color: #f0f9fc;
              }
            }
          }

          // Граница между пунктами
          li:not(:last-child) a {
            border-bottom: 1px solid #eee;
          }
        }

        &:hover .dropdown-menu {
          display: block;
          opacity: 1;
          visibility: visible;
          pointer-events: auto;
          animation: dropdownSlideDown 0.3s ease forwards;
        }
      }
    }
  }

  .container {
    position: relative;
    z-index: 1;
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 10px 20px;
    height: 60px;
  }

  .logo p {
    font-size: 16px;
    font-weight: 600;
    font-family: "Comfortaa", sans-serif;
    transition: 0.3s;

    span {
      color: #00c3f5;
    }
    
    &:hover {
      color: $blue;
    }
  }

  .phone-box {
    text-align: center;

    .phone {
      cursor: pointer;

      &:hover {
        color: $blue;
      }
    }

    .txt-phone {
      font-size: 9px;
    }
  }
}
</style>