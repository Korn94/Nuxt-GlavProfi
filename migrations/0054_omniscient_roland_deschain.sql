-- Исполнители задачи: несколько пользователей на одну задачу.
-- `boards_tasks.assigned_to` остаётся как зеркало первого исполнителя (обратная
-- совместимость), поэтому существующие назначения переносим в новую таблицу — бэкфилл в конце файла.
CREATE TABLE `boards_task_assignees` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`task_id` bigint unsigned NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`created_at` datetime DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `boards_task_assignees_id` PRIMARY KEY(`id`),
	CONSTRAINT `boards_task_assignees_task_user_uq` UNIQUE(`task_id`,`user_id`)
);
--> statement-breakpoint
ALTER TABLE `boards_task_assignees` ADD CONSTRAINT `boards_task_assignees_task_id_boards_tasks_id_fk` FOREIGN KEY (`task_id`) REFERENCES `boards_tasks`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `boards_task_assignees` ADD CONSTRAINT `boards_task_assignees_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `boards_task_assignees_task_idx` ON `boards_task_assignees` (`task_id`);--> statement-breakpoint
CREATE INDEX `boards_task_assignees_user_idx` ON `boards_task_assignees` (`user_id`);--> statement-breakpoint
-- Бэкфилл: одиночный `assigned_to` (если был) становится единственным исполнителем задачи.
-- `INSERT IGNORE` — на случай повторного прогона (уникальный индекс task_id + user_id).
INSERT IGNORE INTO `boards_task_assignees` (`task_id`, `user_id`)
SELECT `id`, `assigned_to` FROM `boards_tasks` WHERE `assigned_to` IS NOT NULL;