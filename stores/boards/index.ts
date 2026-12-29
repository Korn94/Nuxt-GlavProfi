// stores/boards/index.ts
/**
 * 🗂️ Стор модуля «Доски задач» (v2) — единственный источник состояния на клиенте.
 *
 * Модель: папки → доски → колонки → задачи (+ плоские подзадачи, комментарии).
 * - положение задачи определяется ТОЛЬКО `columnId`;
 * - завершённость — тип колонки (`kind === 'done'`), поля `status` нет;
 * - исполнители задачи (их может быть несколько) приходят в DTO задачи (`assignees`),
 *   справочник для выбора — `GET /api/boards/assignees` (`assignees`, `fetchAssignees()`);
 * - вместо десятка сторов — один: `folders`, `boards`, `snapshot` (+ кэш комментариев);
 * - индивидуальные настройки доски приходят в `BoardDto.settings` (реестр —
 *   `shared/types/boardSettings.ts`), меняются через `updateBoardSettings(patch)`
 *   (`PUT /api/boards/:id/settings`).
 *
 * Все мутации возвращают DTO из ответа сервера и сразу применяют его к локальному
 * состоянию (оптимистичных перестановок нет — порядок приходит из ответа
 * `PUT .../order`), поэтому клиент и БД не расходятся.
 *
 * Realtime: сервер шлёт одно событие `board:changed` в комнату `board:{id}`;
 * страница доски (app/composables/boards/useBoardRealtime.ts) вызывает
 * `refreshSnapshot()` — стратегия «инвалидация → перезапрос».
 *
 * ⚠️ `useApi()` вызывается внутри действий (как в остальных сторах проекта):
 * он использует Nuxt-контекст, которого нет на этапе создания стора в SSR.
 */
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { useApi } from '~/composables/useApi'
import type {
  BoardAssigneeDto,
  BoardColumnCreateInput,
  BoardColumnDto,
  BoardColumnUpdateInput,
  BoardCommentCreateInput,
  BoardCommentDto,
  BoardCreateInput,
  BoardDto,
  BoardFolderCategory,
  BoardFolderCreateInput,
  BoardFolderDto,
  BoardFolderUpdateInput,
  BoardSnapshotDto,
  BoardSubtaskCreateInput,
  BoardSubtaskDto,
  BoardSubtaskUpdateInput,
  BoardTaskCreateInput,
  BoardTaskDto,
  BoardTaskReorderInput,
  BoardTaskWithSubtasksDto
} from 'shared/types/boards'
import type { BoardSettings, BoardSettingsPatch } from 'shared/types/boardSettings'
import type {
  BoardSubscriptionUpdateResponse,
  BoardTaskSubscriptionUpdateResponse
} from 'shared/types/boardSubscriptions'

/** Человекочитаемое сообщение об ошибке запроса ($fetch error / h3 createError) */
function failMessage(err: any): string {
  return (
    err?.data?.statusMessage ||
    err?.data?.message ||
    err?.statusMessage ||
    err?.message ||
    'Не удалось выполнить запрос'
  )
}

export const useBoardsStore = defineStore('boards', () => {
  // ============================================
  // STATE
  // ============================================
  const folders = ref<BoardFolderDto[]>([])
  const boards = ref<BoardDto[]>([])
  /** Агрегат открытой доски: доска + колонки + задачи с подзадачами */
  const snapshot = ref<BoardSnapshotDto | null>(null)
  /** Комментарии по задачам (грузятся лениво из модалки задачи) */
  const comments = ref<Record<number, BoardCommentDto[]>>({})
  /** Справочник исполнителей задач (активные пользователи, кроме партнёров) */
  const assignees = ref<BoardAssigneeDto[]>([])

  const foldersLoading = ref(false)
  const boardsLoading = ref(false)
  const snapshotLoading = ref(false)
  const assigneesLoading = ref(false)
  /** Идёт сохранение настроек доски (блокирует тумблеры в панели настроек) */
  const settingsSaving = ref(false)
  /** Идёт сохранение своей подписки на доску (блокирует колокольчик) */
  const subscriptionSaving = ref(false)
  /** ID задачи, по которой сохраняется подписка (блокирует её колокольчик) */
  const taskSubscriptionSaving = ref<number | null>(null)
  const error = ref<string | null>(null)

  // ============================================
  // GETTERS
  // ============================================
  const currentBoard = computed<BoardDto | null>(() => snapshot.value?.board ?? null)
  const columns = computed<BoardColumnDto[]>(() => snapshot.value?.columns ?? [])
  const tasks = computed<BoardTaskWithSubtasksDto[]>(() => snapshot.value?.tasks ?? [])

  /** Папки одной категории (`objects` — доски объектов, `general` — общие) */
  function foldersOfCategory(category: BoardFolderCategory): BoardFolderDto[] {
    return folders.value.filter(folder => folder.category === category)
  }

  /** Доски папки (в порядке `order`) */
  function boardsOfFolder(folderId: number): BoardDto[] {
    return boards.value
      .filter(board => board.folderId === folderId)
      .sort((a, b) => a.order - b.order || a.id - b.id)
  }

  /** Задачи колонки в порядке отображения (порядок массива snapshot.tasks) */
  function tasksOfColumn(columnId: number): BoardTaskWithSubtasksDto[] {
    return tasks.value.filter(task => task.columnId === columnId)
  }

  /** Задача по ID из текущего снапшота */
  function taskById(taskId: number): BoardTaskWithSubtasksDto | null {
    return tasks.value.find(task => task.id === taskId) ?? null
  }

  function commentsOfTask(taskId: number): BoardCommentDto[] {
    return comments.value[taskId] ?? []
  }

  /** Исполнитель из справочника по ID (для подписей/chips) */
  function assigneeById(id: number): BoardAssigneeDto | null {
    return assignees.value.find(assignee => assignee.id === id) ?? null
  }

  // ============================================
  // ВНУТРЕННИЕ ХЕЛПЕРЫ
  // ============================================
  async function call<T>(runner: () => Promise<T>): Promise<T> {
    error.value = null
    try {
      return await runner()
    } catch (err) {
      error.value = failMessage(err)
      throw err
    }
  }

  function patchTask(task: BoardTaskDto): void {
    const snap = snapshot.value
    if (!snap) return
    snapshot.value = {
      ...snap,
      tasks: snap.tasks.map(item =>
        item.id === task.id ? { ...item, ...task, subtasks: item.subtasks } : item
      )
    }
  }

  function patchSubtask(subtask: BoardSubtaskDto): void {
    const snap = snapshot.value
    if (!snap) return
    snapshot.value = {
      ...snap,
      tasks: snap.tasks.map(task => {
        if (task.id !== subtask.taskId) return task
        const exists = task.subtasks.some(item => item.id === subtask.id)
        return {
          ...task,
          subtasks: exists
            ? task.subtasks.map(item => (item.id === subtask.id ? subtask : item))
            : [...task.subtasks, subtask]
        }
      })
    }
  }

  // ============================================
  // 👥 ИСПОЛНИТЕЛИ ЗАДАЧ
  // ============================================
  /**
   * Справочник исполнителей (`/api/boards/assignees`).
   * `force = false` — повторно не перечитываем, если уже загружен.
   */
  async function fetchAssignees(force = false): Promise<BoardAssigneeDto[]> {
    if (!force && assignees.value.length > 0) return assignees.value
    assigneesLoading.value = true
    try {
      const res = await call(() =>
        useApi().get<{ assignees: BoardAssigneeDto[] }>('/api/boards/assignees')
      )
      assignees.value = res.assignees
      return assignees.value
    } finally {
      assigneesLoading.value = false
    }
  }

  // ============================================
  // 📁 ПАПКИ ДОСОК
  // ============================================
  async function fetchFolders(): Promise<void> {
    foldersLoading.value = true
    try {
      const res = await call(() => useApi().get<{ folders: BoardFolderDto[] }>('/api/boards/folders'))
      folders.value = res.folders
    } finally {
      foldersLoading.value = false
    }
  }

  async function createFolder(input: BoardFolderCreateInput): Promise<BoardFolderDto> {
    const res = await call(() => useApi().post<{ folder: BoardFolderDto }>('/api/boards/folders', input))
    folders.value = [...folders.value, res.folder]
    return res.folder
  }

  async function updateFolder(id: number, input: BoardFolderUpdateInput): Promise<BoardFolderDto> {
    const res = await call(() =>
      useApi().put<{ folder: BoardFolderDto }>(`/api/boards/folders/${id}`, input)
    )
    folders.value = folders.value.map(folder => (folder.id === id ? res.folder : folder))
    return res.folder
  }

  async function deleteFolder(id: number): Promise<void> {
    await call(() => useApi().delete(`/api/boards/folders/${id}`))
    folders.value = folders.value.filter(folder => folder.id !== id)
    boards.value = boards.value.filter(board => board.folderId !== id)
    if (snapshot.value?.board.folderId === id) snapshot.value = null
  }

  async function reorderFolders(items: Array<{ id: number; order: number }>): Promise<void> {
    await call(() => useApi().put('/api/boards/folders/order', { items }))
  }

  // ============================================
  // 🗂️ ДОСКИ
  // ============================================
  async function fetchBoards(folderId?: number): Promise<void> {
    boardsLoading.value = true
    try {
      const url = folderId === undefined ? '/api/boards' : `/api/boards?folderId=${folderId}`
      const res = await call(() => useApi().get<{ boards: BoardDto[] }>(url))
      boards.value =
        folderId === undefined
          ? res.boards
          : [...boards.value.filter(board => board.folderId !== folderId), ...res.boards]
    } finally {
      boardsLoading.value = false
    }
  }

  async function createBoard(input: BoardCreateInput): Promise<BoardDto> {
    const res = await call(() => useApi().post<{ board: BoardDto }>('/api/boards', input))
    boards.value = [...boards.value, res.board]
    folders.value = folders.value.map(folder =>
      folder.id === input.folderId
        ? { ...folder, boardsCount: (folder.boardsCount ?? 0) + 1 }
        : folder
    )
    return res.board
  }

  async function updateBoard(id: number, input: Partial<BoardCreateInput>): Promise<BoardDto> {
    const res = await call(() => useApi().put<{ board: BoardDto }>(`/api/boards/${id}`, input))
    boards.value = boards.value.map(board => (board.id === id ? res.board : board))
    if (snapshot.value?.board.id === id) {
      snapshot.value = { ...snapshot.value, board: res.board }
    }
    return res.board
  }

  async function deleteBoard(id: number): Promise<void> {
    await call(() => useApi().delete(`/api/boards/${id}`))
    const removed = boards.value.find(board => board.id === id)
    boards.value = boards.value.filter(board => board.id !== id)
    if (removed) {
      folders.value = folders.value.map(folder =>
        folder.id === removed.folderId
          ? { ...folder, boardsCount: Math.max(0, (folder.boardsCount ?? 1) - 1) }
          : folder
      )
    }
    if (snapshot.value?.board.id === id) snapshot.value = null
  }

  // ============================================
  // ⚙️ НАСТРОЙКИ ДОСКИ (индивидуальные, сейчас — заглушки)
  // ============================================
  /**
   * Частичное обновление настроек открытой доски (PUT /api/boards/:id/settings).
   * Семантика патча — как у персональных настроек: ключа нет — не менять,
   * `null` — сбросить к дефолту, значение — установить.
   * Ответ сервера (эффективные настройки) сразу применяется к снапшоту и списку досок.
   */
  async function updateBoardSettings(patch: BoardSettingsPatch): Promise<BoardSettings | null> {
    const boardId = snapshot.value?.board.id
    if (!boardId) return null
    settingsSaving.value = true
    try {
      const res = await call(() =>
        useApi().put<{ settings: BoardSettings }>(`/api/boards/${boardId}/settings`, patch)
      )
      const snap = snapshot.value
      if (snap && snap.board.id === boardId) {
        snapshot.value = { ...snap, board: { ...snap.board, settings: res.settings } }
      }
      boards.value = boards.value.map(board =>
        board.id === boardId ? { ...board, settings: res.settings } : board
      )
      return res.settings
    } finally {
      settingsSaving.value = false
    }
  }

  // ============================================
  // 🔔 ПОДПИСКА НА ДОСКУ (колокольчик в шапке)
  // ============================================

  /**
   * Подписаться / отписаться от открытой доски (PUT /api/boards/:id/subscription).
   * Ответ сервера ({ subscribed, subscribersCount }) сразу применяется к
   * снапшоту и списку досок — колокольчик и счётчик не «мигают».
   * Ошибку пробрасываем (компонент показывает тост).
   */
  async function setBoardSubscription(
    subscribed: boolean
  ): Promise<BoardSubscriptionUpdateResponse | null> {
    const boardId = snapshot.value?.board.id
    if (!boardId || subscriptionSaving.value) return null
    subscriptionSaving.value = true
    try {
      const res = await call(() =>
        useApi().put<BoardSubscriptionUpdateResponse>(`/api/boards/${boardId}/subscription`, {
          subscribed
        })
      )
      const snap = snapshot.value
      if (snap && snap.board.id === boardId) {
        snapshot.value = {
          ...snap,
          board: {
            ...snap.board,
            isSubscribed: res.subscribed,
            subscribersCount: res.subscribersCount
          }
        }
      }
      boards.value = boards.value.map(board =>
        board.id === boardId
          ? { ...board, isSubscribed: res.subscribed, subscribersCount: res.subscribersCount }
          : board
      )
      return res
    } finally {
      subscriptionSaving.value = false
    }
  }

  // ============================================
  // 🎯 ПОДПИСКА НА ЗАДАЧУ (колокольчик в карточке)
  // ============================================

  /**
   * Следить / перестать следить за задачей (PUT /api/boards/tasks/:id/subscription).
   * Ответ сервера ({ subscribed, subscribersCount }) сразу применяется к задаче
   * в снапшоте — колокольчик не «мигает». Ошибку пробрасываем (компонент — тост).
   */
  async function setTaskSubscription(
    taskId: number,
    subscribed: boolean
  ): Promise<BoardTaskSubscriptionUpdateResponse | null> {
    if (!Number.isInteger(taskId) || taskId <= 0 || taskSubscriptionSaving.value !== null) return null
    taskSubscriptionSaving.value = taskId
    try {
      const res = await call(() =>
        useApi().put<BoardTaskSubscriptionUpdateResponse>(
          `/api/boards/tasks/${taskId}/subscription`,
          { subscribed }
        )
      )
      const snap = snapshot.value
      if (snap && snap.tasks.some(task => task.id === taskId)) {
        snapshot.value = {
          ...snap,
          tasks: snap.tasks.map(task =>
            task.id === taskId ? { ...task, isSubscribed: res.subscribed } : task
          )
        }
      }
      return res
    } finally {
      taskSubscriptionSaving.value = null
    }
  }

  // ============================================
  // 🧩 СНАПШОТ ДОСКИ
  // ============================================

  let snapshotRequestId = 0

  async function fetchSnapshot(boardId: number): Promise<void> {
    const requestId = ++snapshotRequestId
    snapshotLoading.value = true
    try {
      const res = await call(() =>
        useApi().get<BoardSnapshotDto>(`/api/boards/${boardId}/snapshot`)
      )
      // Ответ устарел (пользователь уже переключил доску) — не затираем состояние
      if (requestId !== snapshotRequestId) return
      snapshot.value = {
        board: res.board,
        columns: [...res.columns].sort((a, b) => a.order - b.order || a.id - b.id),
        tasks: res.tasks
      }
    } catch (err) {
      if (requestId === snapshotRequestId) snapshot.value = null
      throw err
    } finally {
      if (requestId === snapshotRequestId) snapshotLoading.value = false
    }
  }

  /** Перечитать снапшот текущей доски (вызывается realtime-событием `board:changed`) */
  async function refreshSnapshot(): Promise<void> {
    const boardId = snapshot.value?.board.id
    if (!boardId) return
    try {
      await fetchSnapshot(boardId)
    } catch {
      // Ошибка уже записана в `error` — realtime-обновление не должно ронять UI
    }
  }

  // ============================================
  // 🧱 КОЛОНКИ
  // ============================================
  async function createColumn(input: BoardColumnCreateInput): Promise<BoardColumnDto | null> {
    const boardId = snapshot.value?.board.id
    if (!boardId) return null
    const res = await call(() =>
      useApi().post<{ column: BoardColumnDto }>(`/api/boards/${boardId}/columns`, input)
    )
    if (snapshot.value) {
      snapshot.value = { ...snapshot.value, columns: [...snapshot.value.columns, res.column] }
    }
    return res.column
  }

  async function updateColumn(
    columnId: number,
    input: BoardColumnUpdateInput
  ): Promise<BoardColumnDto | null> {
    const boardId = snapshot.value?.board.id
    if (!boardId) return null
    const res = await call(() =>
      useApi().put<{ column: BoardColumnDto }>(`/api/boards/${boardId}/columns/${columnId}`, input)
    )
    if (snapshot.value) {
      snapshot.value = {
        ...snapshot.value,
        columns: snapshot.value.columns.map(column => (column.id === columnId ? res.column : column))
      }
    }
    return res.column
  }

  async function deleteColumn(columnId: number): Promise<void> {
    const boardId = snapshot.value?.board.id
    if (!boardId) return
    await call(() => useApi().delete(`/api/boards/${boardId}/columns/${columnId}`))
    if (snapshot.value) {
      snapshot.value = {
        ...snapshot.value,
        columns: snapshot.value.columns.filter(column => column.id !== columnId)
      }
    }
  }

  async function reorderColumns(items: Array<{ id: number; order: number }>): Promise<void> {
    const boardId = snapshot.value?.board.id
    if (!boardId) return
    const res = await call(() =>
      useApi().put<{ columns: BoardColumnDto[] }>(`/api/boards/${boardId}/columns/order`, { items })
    )
    if (snapshot.value) {
      snapshot.value = {
        ...snapshot.value,
        columns: [...res.columns].sort((a, b) => a.order - b.order || a.id - b.id)
      }
    }
  }

  // ============================================
  // ✅ ЗАДАЧИ
  // ============================================
  async function createTask(input: BoardTaskCreateInput): Promise<BoardTaskWithSubtasksDto | null> {
    const boardId = snapshot.value?.board.id
    if (!boardId) return null
    const res = await call(() =>
      useApi().post<{ task: BoardTaskDto }>(`/api/boards/${boardId}/tasks`, input)
    )
    const created: BoardTaskWithSubtasksDto = { ...res.task, subtasks: [] }
    if (snapshot.value) {
      // Новая задача встаёт в начало своей колонки (как и на сервере: `order` меньше остальных)
      const list = snapshot.value.tasks
      const firstInColumn = list.findIndex(task => task.columnId === created.columnId)
      const tasks = [...list]
      tasks.splice(firstInColumn === -1 ? 0 : firstInColumn, 0, created)
      snapshot.value = { ...snapshot.value, tasks }
    }
    return created
  }

  async function updateTask(taskId: number, input: BoardTaskUpdateInput): Promise<BoardTaskDto> {
    const res = await call(() =>
      useApi().put<{ task: BoardTaskDto }>(`/api/boards/tasks/${taskId}`, input)
    )
    patchTask(res.task)
    return res.task
  }

  /**
   * Вернуть задачу на прежнее место (колонка + позиция в ней).
   * Прежнее место помнит сервер (placeHistory.ts); если оно уже неизвестно
   * (истёк срок / рестарт сервера / колонку удалили) — сервер отвечает 409,
   * и вызывающий компонент откатывается к возврату в первую незавершающую колонку.
   */
  async function restoreTask(taskId: number): Promise<BoardTaskDto> {
    const res = await call(() =>
      useApi().post<{ task: BoardTaskDto }>(`/api/boards/tasks/${taskId}/restore`)
    )
    patchTask(res.task)
    return res.task
  }

  async function deleteTask(taskId: number): Promise<void> {
    await call(() => useApi().delete(`/api/boards/tasks/${taskId}`))
    if (snapshot.value) {
      snapshot.value = {
        ...snapshot.value,
        tasks: snapshot.value.tasks.filter(task => task.id !== taskId)
      }
    }
    delete comments.value[taskId]
  }

  /** Сохранить порядок задач доски (в т.ч. перенос между колонками) */
  async function reorderTasks(items: BoardTaskReorderInput['items']): Promise<void> {
    const boardId = snapshot.value?.board.id
    if (!boardId) return
    const res = await call(() =>
      useApi().put<{ tasks: BoardTaskDto[] }>(`/api/boards/${boardId}/tasks/order`, { items })
    )
    const snap = snapshot.value
    if (!snap) return
    const subtasksByTask = new Map(snap.tasks.map(task => [task.id, task.subtasks]))
    snapshot.value = {
      ...snap,
      tasks: res.tasks.map(task => ({ ...task, subtasks: subtasksByTask.get(task.id) ?? [] }))
    }
  }

  // ============================================
  // ☑️ ПОДЗАДАЧИ (плоские)
  // ============================================
  async function createSubtask(
    taskId: number,
    input: BoardSubtaskCreateInput
  ): Promise<BoardSubtaskDto> {
    const res = await call(() =>
      useApi().post<{ subtask: BoardSubtaskDto }>(`/api/boards/tasks/${taskId}/subtasks`, input)
    )
    patchSubtask(res.subtask)
    return res.subtask
  }

  async function updateSubtask(
    subtaskId: number,
    input: BoardSubtaskUpdateInput
  ): Promise<BoardSubtaskDto> {
    const res = await call(() =>
      useApi().put<{ subtask: BoardSubtaskDto }>(`/api/boards/subtasks/${subtaskId}`, input)
    )
    patchSubtask(res.subtask)
    return res.subtask
  }

  async function deleteSubtask(taskId: number, subtaskId: number): Promise<void> {
    await call(() => useApi().delete(`/api/boards/subtasks/${subtaskId}`))
    const snap = snapshot.value
    if (!snap) return
    snapshot.value = {
      ...snap,
      tasks: snap.tasks.map(task =>
        task.id === taskId
          ? { ...task, subtasks: task.subtasks.filter(subtask => subtask.id !== subtaskId) }
          : task
      )
    }
  }

  async function reorderSubtasks(
    taskId: number,
    items: Array<{ id: number; order: number }>
  ): Promise<void> {
    const res = await call(() =>
      useApi().put<{ subtasks: BoardSubtaskDto[] }>(`/api/boards/tasks/${taskId}/subtasks/order`, {
        items
      })
    )
    const snap = snapshot.value
    if (!snap) return
    snapshot.value = {
      ...snap,
      tasks: snap.tasks.map(task => (task.id === taskId ? { ...task, subtasks: res.subtasks } : task))
    }
  }

  // ============================================
  // 💬 КОММЕНТАРИИ
  // ============================================
  async function fetchComments(taskId: number): Promise<BoardCommentDto[]> {
    const res = await call(() =>
      useApi().get<{ comments: BoardCommentDto[] }>(`/api/boards/tasks/${taskId}/comments`)
    )
    comments.value = { ...comments.value, [taskId]: res.comments }
    return res.comments
  }

  async function createComment(
    taskId: number,
    input: BoardCommentCreateInput
  ): Promise<BoardCommentDto> {
    const res = await call(() =>
      useApi().post<{ comment: BoardCommentDto }>(`/api/boards/tasks/${taskId}/comments`, input)
    )
    comments.value = { ...comments.value, [taskId]: [...commentsOfTask(taskId), res.comment] }
    return res.comment
  }

  async function updateComment(
    taskId: number,
    commentId: number,
    input: BoardCommentCreateInput
  ): Promise<BoardCommentDto> {
    const res = await call(() =>
      useApi().put<{ comment: BoardCommentDto }>(`/api/boards/comments/${commentId}`, input)
    )
    comments.value = {
      ...comments.value,
      [taskId]: commentsOfTask(taskId).map(item => (item.id === commentId ? res.comment : item))
    }
    return res.comment
  }

  async function deleteComment(taskId: number, commentId: number): Promise<void> {
    await call(() => useApi().delete(`/api/boards/comments/${commentId}`))
    comments.value = {
      ...comments.value,
      [taskId]: commentsOfTask(taskId).filter(item => item.id !== commentId)
    }
  }

  // ============================================
  // СБРОС (app/utils/resetStores.ts)
  // ============================================
  function clearState(): void {
    folders.value = []
    boards.value = []
    snapshot.value = null
    comments.value = {}
    assignees.value = []
    error.value = null
    snapshotRequestId++
  }

  return {
    // State
    folders,
    boards,
    snapshot,
    comments,
    assignees,
    foldersLoading,
    boardsLoading,
    snapshotLoading,
    assigneesLoading,
    settingsSaving,
    subscriptionSaving,
    taskSubscriptionSaving,
    error,

    // Getters
    currentBoard,
    columns,
    tasks,
    foldersOfCategory,
    boardsOfFolder,
    tasksOfColumn,
    taskById,
    commentsOfTask,
    assigneeById,

    // Actions — исполнители
    fetchAssignees,

    // Actions — папки
    fetchFolders,
    createFolder,
    updateFolder,
    deleteFolder,
    reorderFolders,

    // Actions — доски
    fetchBoards,
    createBoard,
    updateBoard,
    deleteBoard,
    updateBoardSettings,

    // Actions — подписка на доску
    setBoardSubscription,

    // Actions — подписка на задачу
    setTaskSubscription,

    // Actions — снапшот
    fetchSnapshot,
    refreshSnapshot,

    // Actions — колонки
    createColumn,
    updateColumn,
    deleteColumn,
    reorderColumns,

    // Actions — задачи
    createTask,
    updateTask,
    restoreTask,
    deleteTask,
    reorderTasks,

    // Actions — подзадачи
    createSubtask,
    updateSubtask,
    deleteSubtask,
    reorderSubtasks,

    // Actions — комментарии
    fetchComments,
    createComment,
    updateComment,
    deleteComment,

    // Сброс
    clearState
  }
})
