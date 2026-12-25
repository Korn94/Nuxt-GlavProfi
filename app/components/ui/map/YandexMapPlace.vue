<!-- app/components/ui/map/YandexMapPlace.vue -->
<!--
  Карта одного места (офис на /contacts) на JavaScript API Яндекс.Карт 2.1.

  Заменяет iframe-виджет https://yandex.ru/map-widget/v1/, внутри которого
  Яндекс показывает собственную рекламу (РСЯ: yandex.ru/ads/system/context.js).
  JS API 2.1 рекламный загрузчик не подключает — карта остаётся чистой,
  без сторонних iframe и без оплаты тарифа «Базовый (без рекламы)».
-->
<template>
  <!-- data-ux-ignore: клики/драг по карте — не «мёртвые» клики и не шум тепловой карты -->
  <div class="map-place" data-ux-ignore>
    <div
      ref="mapContainer"
      class="map-place__canvas"
      :style="{ height: `${height}px` }"
      role="region"
      :aria-label="`Карта: ${title}`"
    ></div>

    <!-- Загрузка карты -->
    <div v-if="loading" class="map-place__loading">
      <div class="map-place__spinner"></div>
      <p>Загружаем карту…</p>
    </div>

    <!-- Fallback: нет ключа или API не загрузился — показываем адрес и ссылку -->
    <div v-if="failed" class="map-place__fallback">
      <Icon name="mdi:map-marker" size="24" />
      <div class="map-place__fallback-text">
        <strong>{{ title }}</strong>
        <span>{{ address }}</span>
      </div>
      <a :href="routeUrl" target="_blank" rel="noopener noreferrer">
        Построить маршрут
      </a>
    </div>

    <!-- Подсказки под картой: работают и без JS API -->
    <div class="map-place__actions">
      <a :href="routeUrl" class="map-place__action" target="_blank" rel="noopener noreferrer">
        <Icon name="mdi:routes" size="18" />
        <span>Построить маршрут</span>
      </a>
      <a :href="cardUrl" class="map-place__action" target="_blank" rel="noopener noreferrer">
        <Icon name="mdi:map-search-outline" size="18" />
        <span>Организация на Яндекс.Картах</span>
      </a>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

const props = defineProps({
  // Порядок координат как у Яндекс.Карт: [широта, долгота]
  center: {
    type: Array,
    default: () => [54.626282, 39.741933]
  },
  zoom: {
    type: Number,
    default: 17
  },
  height: {
    type: Number,
    default: 400
  },
  title: {
    type: String,
    default: 'Офис ГлавПрофи'
  },
  address: {
    type: String,
    default: 'г. Рязань, Право-Лыбедская ул., 40'
  },
  // Карточка организации на Яндекс.Картах
  cardUrl: {
    type: String,
    default: 'https://yandex.ru/maps/org/glavprofi/187227784297/'
  },
  // Маршрут до офиса от текущего местоположения пользователя
  routeUrl: {
    type: String,
    default: 'https://yandex.ru/maps/?rtext=~54.626282%2C39.741933&rtt=auto'
  }
})

const { load: loadYandexMaps } = useYandexMaps()

const mapContainer = ref(null)
const loading = ref(true)
const failed = ref(false)

let map = null

/** Экранирование значений, попадающих в HTML-балун карты. */
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[char]))

const balloonBody = computed(() => {
  const title = escapeHtml(props.title)
  const address = escapeHtml(props.address)
  const routeUrl = escapeHtml(props.routeUrl)

  return (
    '<div style="font-family:Rubik, Arial, sans-serif;font-size:14px;line-height:1.45;color:#18191b;max-width:240px">' +
      `<div style="font-weight:600;margin-bottom:4px">${title}</div>` +
      `<div style="color:#666">${address}</div>` +
      `<a href="${routeUrl}" target="_blank" rel="noopener noreferrer" ` +
        'style="display:inline-block;margin-top:10px;padding:8px 12px;background:#00c3f5;color:#fff;' +
        'border-radius:8px;text-decoration:none;font-weight:600">Построить маршрут</a>' +
    '</div>'
  )
})

/** Кастомный маркер — визуально как на карте портфолио (синяя «капля»). */
const createMarkerLayout = (ymaps) => {
  return ymaps.templateLayoutFactory.createClass(
    '<div class="place-marker">' +
      '<div class="place-marker__pin">' +
        '<div class="place-marker__icon">' +
          '<svg width="24" height="24" viewBox="0 0 24 24" fill="none">' +
            '<path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z" fill="currentColor"/>' +
          '</svg>' +
        '</div>' +
      '</div>' +
    '</div>'
  )
}

const initMap = async () => {
  try {
    const ymaps = await loadYandexMaps()

    if (!mapContainer.value) return

    map = new ymaps.Map(mapContainer.value, {
      center: props.center,
      zoom: props.zoom,
      controls: ['zoomControl']
    }, {
      suppressMapOpenBlock: true
    })

    // Зум колесом мыши: приближение/отдаление карты, как на карте портфолио.
    // Поведение включено в API по умолчанию, но вызываем явно — чтобы оно
    // не зависело от версии API и будущих изменений дефолтов.
    map.behaviors.enable('scrollZoom')

    const placemark = new ymaps.Placemark(props.center, {
      hintContent: props.title,
      balloonContentBody: balloonBody.value
    }, {
      iconLayout: createMarkerLayout(ymaps),
      iconShape: {
        type: 'Circle',
        coordinates: [26, 26],
        radius: 26
      },
      iconOffset: [-26, -52]
    })

    map.geoObjects.add(placemark)
    loading.value = false
  } catch (error) {
    // Не роняем страницу контактов: вместо пустой плашки покажем адрес и ссылки
    console.error('Ошибка инициализации карты офиса:', error)
    loading.value = false
    failed.value = true
  }
}

onMounted(() => {
  initMap()
})

onBeforeUnmount(() => {
  if (map) {
    map.destroy()
    map = null
  }
})
</script>

<style lang="scss" scoped>
.map-place {
  position: relative;
  width: 100%;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.1);
  border: 1px solid rgba(0, 0, 0, 0.06);
  background: #f2f4f7;
}

.map-place__canvas {
  width: 100%;
  min-height: 280px;
}

.map-place__loading {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  background: rgba(247, 247, 247, 0.95);

  p {
    margin: 0;
    font-size: 0.9rem;
    color: #666;
  }
}

.map-place__spinner {
  width: 40px;
  height: 40px;
  border: 3px solid rgba(0, 0, 0, 0.08);
  border-top-color: #00c3f5;
  border-radius: 50%;
  animation: map-place-spin 0.8s linear infinite;
}

.map-place__fallback {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  padding: 1.5rem;
  text-align: center;
  background: #f7f7f7;
  color: #18191b;

  :deep(.icon) {
    color: #00c3f5;
  }

  a {
    display: inline-block;
    margin-top: 0.25rem;
    padding: 0.6rem 1rem;
    border-radius: 8px;
    background: #00c3f5;
    color: #fff;
    font-weight: 600;
    font-size: 0.9rem;
    text-decoration: none;
  }
}

.map-place__fallback-text {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;

  strong {
    font-size: 1rem;
  }

  span {
    font-size: 0.9rem;
    color: #666;
  }
}

.map-place__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  justify-content: center;
  padding: 0.9rem 1rem;
  background: #fff;
  border-top: 1px solid rgba(0, 0, 0, 0.06);
}

.map-place__action {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  min-height: 40px;
  padding: 0.5rem 0.9rem;
  border-radius: 8px;
  border: 1px solid rgba(0, 195, 245, 0.35);
  color: #0a7ea4;
  font-size: 0.9rem;
  font-weight: 600;
  text-decoration: none;
  transition: background-color 0.2s ease, color 0.2s ease;

  &:hover {
    background: rgba(0, 195, 245, 0.1);
    color: #00a3cf;
  }

  &:active {
    transform: scale(0.98);
  }
}

:deep(.place-marker) {
  cursor: pointer;

  .place-marker__pin {
    width: 52px;
    height: 52px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #fff;
    border-radius: 50% 50% 50% 0;
    transform: rotate(-45deg);
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.25);
    border: 3px solid #00c3f5;
    transition: transform 0.2s ease, background-color 0.2s ease;
  }

  .place-marker__icon {
    display: flex;
    align-items: center;
    justify-content: center;
    transform: rotate(45deg);
    color: #00c3f5;
  }

  &:hover .place-marker__pin {
    background: #00c3f5;

    .place-marker__icon {
      color: #fff;
    }
  }
}

@keyframes map-place-spin {
  to { transform: rotate(360deg); }
}

@media (prefers-reduced-motion: reduce) {
  .map-place__spinner {
    animation: none;
  }

  :deep(.place-marker) .place-marker__pin {
    transition: none;
  }
}
</style>
