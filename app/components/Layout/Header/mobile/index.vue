<!-- app\components\Layout\Header\mobile\index.vue -->
<template>
  <div class="mobile-bottom-nav">
    <!-- ❄️ Новогодний декор панели: свечение у правого края + огоньки на жёлтой ленте.
         Удаление: этот блок + правила .ny-mobile-decor в <style>. -->
    <div class="ny-mobile-decor" aria-hidden="true">
      <div class="ny-mobile-decor__lights">
        <span
          v-for="i in 10"
          :key="i"
          class="ny-mobile-decor__light"
          :class="`ny-mobile-decor__light--c${(i - 1) % 3}`"
          :style="{ animationDelay: `-${((i - 1) * 0.27).toFixed(2)}s` }"
        />
      </div>
    </div>
    <!-- Нижнее меню -->
     <div class="name"><p><span>ГлавПрофи</span> - ремонт коммерческих помещений</p></div>
    <nav>
      <ul>
        <li :class="{ active: !isMenuActive && currentRoute === 'index' }">
          <nuxt-link to="/" @click="closeMenus">
            <Icon name="mdi:home" size="22px" />
            <span class="label">Главная</span>
          </nuxt-link>
        </li>
        <li :class="{ active: !isMenuActive && isPriceRoute }">
          <nuxt-link to="/prices/otdelochnye-raboty" @click="closeMenus">
            <Icon name="mdi:tag" size="22px" />
            <span class="label">Прайс-лист</span>
          </nuxt-link>
        </li>
        <li>
          <a href="tel:+79109096947" @click="closeMenus">
            <Icon name="mdi:phone" size="22px" />
            <span class="label">Заказать</span>
          </a>
        </li>
        <li :class="{ active: isMenuActive }" @click="toggleMenu">
          <Icon name="mdi:hamburger-menu" size="22px" />
          <span class="label">Меню</span>
        </li>
      </ul>
    </nav>

    <!-- Модальное окно для "Меню" -->
    <div v-if="isMenuOpen" class="menu-overlay" @click="closeMenus">
      <div class="menu-background"></div>
      <div class="menu" @click.stop>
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
        <ul>
          <li :class="{ active: currentRoute === 'index' && !isFeedbackActive }">
            <nuxt-link to="/" @click="closeMenus">Главная</nuxt-link>
          </li>
          <li :class="{ active: isServiceActive }">
            <nuxt-link to="/remont-pomescheniy" @click="closeMenus">Услуги</nuxt-link>
          </li>
          <li :class="{ active: isProjectsRoute }">
            <nuxt-link to="/projects" @click="closeMenus">Портфолио</nuxt-link>
          </li>
          <li :class="{ active: isPriceRoute }">
            <nuxt-link to="/prices/otdelochnye-raboty" @click="closeMenus">Цены</nuxt-link>
          </li>
          <li :class="{ active: isFeedbackActive }">
            <nuxt-link to="/#feedback" @click="closeMenus">Отзывы</nuxt-link>
          </li>
          <li :class="{ active: currentRoute === 'about' }">
            <nuxt-link to="/about" @click="closeMenus">О нас</nuxt-link>
          </li>
          <li :class="{ active: currentRoute === 'contacts' }">
            <nuxt-link to="/contacts" @click="closeMenus">Контакты</nuxt-link>
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, watch, computed } from "vue";
import { useRoute } from "vue-router";

const route = useRoute();

// Текущий маршрут
const currentRoute = ref(route.name);

// Состояние модальных окон
const isServiceMenuOpen = ref(false);
const isMenuOpen = ref(false);

// Проверка активности пункта "Меню"
const isMenuActive = computed(() => {
  return isMenuOpen.value;
});

// Проверка, является ли текущий маршрут частью /prices/
const isPriceRoute = computed(() => {
  return route.path.startsWith('/prices/');
});

// Проверка, является ли текущий маршрут частью /projects (/projects и /projects/[slug])
const isProjectsRoute = computed(() => {
  return route.path.startsWith('/projects');
});

// Проверка, является ли текущий маршрут разделом "Услуги" (/remont-pomescheniy и подстраницы)
const isServiceActive = computed(() => {
  return route.path.startsWith('/remont-pomescheniy');
});

// Проверка активности пункта "Отзывы" (якорь #feedback на главной)
const isFeedbackActive = computed(() => {
  return route.path === '/' && route.hash === '#feedback';
});

// Отслеживание изменения маршрута
watch(
  () => route.name,
  (newRoute) => {
    currentRoute.value = newRoute;
    closeMenus();
  }
);

// Открытие/закрытие модального окна "Меню"
const toggleMenu = () => {
  if (isServiceMenuOpen.value) {
    isServiceMenuOpen.value = false; // Закрываем услуги, если они открыты
  }
  isMenuOpen.value = !isMenuOpen.value;
};

// Закрытие всех модальных окон
const closeMenus = () => {
  isServiceMenuOpen.value = false;
  isMenuOpen.value = false;
};
</script>

<style lang="scss" scoped>
.mobile-bottom-nav {
  position: fixed;
  bottom: 0;
  left: 0;
  width: 100%;
  z-index: 300;
  // transform: translateZ(0);

  span {
    color: unset;
  }

  li, a, p {
    font-family: "Comfortaa", sans-serif;
  }

  nav {
    border-top: 1px solid $color-muted;
    background: $text-dark;
    
    ul {
      display: flex;
      justify-content: space-around;
      align-items: center;
      padding: 0;
      margin: 0;
      list-style: none;

      li {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 10px 0;
        cursor: pointer;
        transition: color 0.3s ease;
        color: $text-light;
        
        &.active {
          color: $blue;
        }

        .label {
          font-size: 10px;
          margin-top: 4px;
        }

        a {
          text-decoration: none;
          color: inherit;
          display: flex;
          flex-direction: column;
          align-items: center;
        }
      }
    }
  }

  .name {
    background: $background-gray;
    padding: 3px;

    p {
      color: $text-light;
      font-size: 10px;
      text-align: center;

      span {
        color: $blue;
      }
    }
  }
}

/* Добавляем стили для модального окна "Меню" */
.menu-overlay {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  display: flex;
  justify-content: flex-end;
  align-items: flex-end;
  z-index: -1;

  /* Затемнённый фон */
  .menu-background {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background-color: rgba(0, 0, 0, 0.4);
    backdrop-filter: blur(5px);
    z-index: 1;
  }

  /* Само модальное окно */
  .menu {
    position: relative;
    z-index: 2;
    background: $background-gray;
    // backdrop-filter: blur(5px);
    width: 100%;
    // max-height: 50%;
    overflow-y: auto;
    border-top-left-radius: $border-radius;
    border-top-right-radius: $border-radius;
    padding: 20px 20px 70px;
    opacity: 0;
    animation: fadeIn 0.3s forwards;

    ul {
      list-style: none;
      padding: 0;
      margin: 0;

      li {
        padding: 10px;
        cursor: pointer;
        color: $text-light;
        transition: background-color 0.3s ease;
        border-radius: $border-radius;

        &.active {
          background-color: $blue;
        }
        
        &:hover {
          background-color: $background-light;
          color: $text-dark;
        }

        a {
          text-decoration: none;
          color: inherit;
          display: block;
        }
      }
    }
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

    // Огоньки, нанизанные на ленту.
    &__lights {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      z-index: 2;
      display: flex;
      justify-content: space-between;
      box-sizing: border-box;
      padding: 0 14px;
    }

    &__light {
      width: 3px;
      height: 3px;
      border-radius: 50%;
      background: #fab702;
      box-shadow: 0 0 6px 1px rgba(250, 183, 2, 0.9);
      animation: ny-mobile-twinkle 3.2s ease-in-out infinite;

      &--c1 {
        background: #7bd88f;
        box-shadow: 0 0 6px 1px rgba(123, 216, 143, 0.9);
      }

      &--c2 {
        background: #e53935;
        box-shadow: 0 0 6px 1px rgba(229, 57, 53, 0.9);
      }
    }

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

  // Тёмная часть панели: мягкое красно-золотое свечение справа
  // (серая полоса «ГлавПрофи…» остаётся чистой).
  nav {
    position: relative;
    overflow: hidden;

    &::before {
      content: '';
      position: absolute;
      inset: 0;
      pointer-events: none;
      background:
        radial-gradient(90% 150% at 100% 0%, rgba(198, 40, 40, 0.42) 0%, transparent 62%),
        radial-gradient(70% 130% at 80% 0%, rgba(250, 183, 2, 0.2) 0%, transparent 58%);
    }
  }

  // Текст и иконки — поверх декора.
  .name p,
  nav ul {
    position: relative;
    z-index: 2;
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

.menu-overlay .menu ul {
  position: relative;
  z-index: 2;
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

  .ny-mobile-decor__light {
    animation: none;
    opacity: 0.8;
  }
}
</style>