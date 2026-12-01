<template>
  <!--
    Собственного DOM у компонента нет: Sortable вешается на уже существующий
    контейнер родителя (`.category-block__list` / `.works-list`). Разметку
    добавлять нельзя ещё и потому, что лишний узел внутри сортируемого списка
    сдвинул бы индексы в `onEnd` (oldIndex/newIndex) и порядок сохранения.
  -->
</template>

<script setup lang="ts">
// app/components/pages/public/prices/PriceSortableBridge.vue
/**
 * 🌉 Мост к `usePriceSortable` — чтобы SortableJS не попадал в публичный чанк.
 *
 * `usePriceSortable` статически импортирует `vue-draggable-plus` (внутри —
 * SortableJS, ~60 КБ). Пока этот импорт жил прямо в `PriceCategory.vue` и
 * `PriceSubcategory.vue`, чанк страницы прайса весил ~124 КБ и его целиком
 * скачивал КАЖДЫЙ анонимный посетитель — хотя drag разрешён только админу.
 *
 * Теперь композабл вызывается только здесь, а сам мост грузится лениво
 * (`<LazyPagesPublicPricesPriceSortableBridge>` внутри `<ClientOnly>`, под
 * `v-if="isAdmin"`). У анонима чанк с Sortable не запрашивается вообще,
 * у админа — грузится один раз и вешает Sortable на готовый контейнер.
 *
 * ⚠️ Почему не `await import('vue-draggable-plus')` внутри композабла:
 * `useDraggable()` регистрирует `onMounted`/`onUnmounted`/`watch` в
 * setup-контексте. После `await` компонент уже потерян, `onMounted` не
 * сработает («no active component instance»), и drag молча перестанет
 * инициализироваться. Поэтому лениво грузится не библиотека, а весь компонент
 * с корректным жизненным циклом.
 *
 * `<ClientOnly>` у родителя: Sortable — чисто клиентская штука (на сервере
 * композабл делает no-op), а мост ничего не рендерит, поэтому пустой
 * серверный отклик и клиентская разметка не расходятся при гидратации.
 */
import { toRef } from 'vue'
import { usePriceSortable } from '~/composables/usePriceSortable'
import type { PriceEntity } from 'stores/price/types'

const props = defineProps<{
  /** Контейнер списка из родителя (template ref → уже DOM-узел или null) */
  container: HTMLElement | null
  /** Сущность для reorder-эндпоинта: 'subcategories' | 'items' */
  entity: PriceEntity
  /** Геттер реального reactive-массива стора (например `() => category.subcategories`) */
  list: () => Array<{ id: number; order?: number }>
  /** Активен ли drag: админ и нет активного поиска (при поиске списки — копии) */
  enabled: boolean
  /** Селектор «ручки», за которую начинается перенос */
  handle?: string
  /** Селектор перетаскиваемых элементов внутри контейнера */
  draggable?: string
  /** Селектор элементов, которые нельзя перетаскивать */
  filter?: string
}>()

usePriceSortable({
  el: toRef(props, 'container'),
  entity: props.entity,
  list: () => props.list(),
  isEnabled: () => props.enabled,
  handle: props.handle,
  draggable: props.draggable,
  filter: props.filter,
})
</script>
