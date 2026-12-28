// server/socket/handlers/index.ts
/**
 * Баррель обработчиков Socket.IO.
 *
 * Реэкспортирует модули, чьи регистраторы вызываются из setupSocketServer():
 * - user     — setupUserHandlers()
 * - activity — setupActivityHandlers()
 * - objects  — setupObjectHandlers()
 *
 * status — экспортирует broadcastStatus() (используется activity/user-обработчиками);
 * собственного регистратора нет: 'status:update' удалён в P7 (клиент его не отправлял).
 *
 * Эмиттеры досок — server/socket/handlers/boards.ts (notifyBoardChanged),
 * в баррель не выносятся: вызываются только из сервиса досок.
 */
export * from './user'
export * from './activity'
export * from './status'
export * from './objects'
