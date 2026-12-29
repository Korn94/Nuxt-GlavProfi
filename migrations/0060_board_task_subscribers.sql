CREATE TABLE `board_task_subscribers` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`task_id` bigint unsigned NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`source` varchar(16) NOT NULL DEFAULT 'manual',
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `board_task_subscribers_id` PRIMARY KEY(`id`),
	CONSTRAINT `board_task_subs_task_user_uq` UNIQUE(`task_id`,`user_id`)
);
--> statement-breakpoint
ALTER TABLE `board_task_subscribers` ADD CONSTRAINT `board_task_subscribers_task_id_boards_tasks_id_fk` FOREIGN KEY (`task_id`) REFERENCES `boards_tasks`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `board_task_subscribers` ADD CONSTRAINT `board_task_subscribers_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `board_task_subs_task_idx` ON `board_task_subscribers` (`task_id`);--> statement-breakpoint
CREATE INDEX `board_task_subs_user_idx` ON `board_task_subscribers` (`user_id`);