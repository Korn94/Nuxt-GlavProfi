CREATE TABLE `boards_log` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`board_id` bigint unsigned NOT NULL,
	`task_id` bigint unsigned,
	`entity` varchar(20) NOT NULL,
	`entity_id` bigint unsigned,
	`entity_title` varchar(255),
	`action` varchar(20) NOT NULL,
	`actor_id` bigint unsigned,
	`actor_name` varchar(255),
	`changes` json,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `boards_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `user_notification_prefs` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`scope` varchar(32) NOT NULL DEFAULT 'global',
	`category` varchar(32) NOT NULL,
	`type` varchar(64) NOT NULL DEFAULT '*',
	`enabled` boolean NOT NULL DEFAULT true,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `user_notification_prefs_id` PRIMARY KEY(`id`),
	CONSTRAINT `unp_user_scope_uq` UNIQUE(`user_id`,`scope`,`category`,`type`)
);
--> statement-breakpoint
ALTER TABLE `user_notifications` ADD `coalesce_key` varchar(128);--> statement-breakpoint
ALTER TABLE `boards_log` ADD CONSTRAINT `boards_log_board_id_boards_id_fk` FOREIGN KEY (`board_id`) REFERENCES `boards`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `boards_log` ADD CONSTRAINT `boards_log_task_id_boards_tasks_id_fk` FOREIGN KEY (`task_id`) REFERENCES `boards_tasks`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `boards_log` ADD CONSTRAINT `boards_log_actor_id_users_id_fk` FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `user_notification_prefs` ADD CONSTRAINT `user_notification_prefs_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `board_log_board_created_idx` ON `boards_log` (`board_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `board_log_board_entity_idx` ON `boards_log` (`board_id`,`entity`,`created_at`);--> statement-breakpoint
CREATE INDEX `board_log_board_actor_idx` ON `boards_log` (`board_id`,`actor_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `board_log_task_idx` ON `boards_log` (`task_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `unp_user_idx` ON `user_notification_prefs` (`user_id`);--> statement-breakpoint
CREATE INDEX `un_user_coalesce_idx` ON `user_notifications` (`user_id`,`coalesce_key`,`created_at`);