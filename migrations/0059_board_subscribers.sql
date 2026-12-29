CREATE TABLE `board_subscribers` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`board_id` bigint unsigned NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`source` varchar(16) NOT NULL DEFAULT 'manual',
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `board_subscribers_id` PRIMARY KEY(`id`),
	CONSTRAINT `board_subscribers_board_user_uq` UNIQUE(`board_id`,`user_id`)
);
--> statement-breakpoint
ALTER TABLE `board_subscribers` ADD CONSTRAINT `board_subscribers_board_id_boards_id_fk` FOREIGN KEY (`board_id`) REFERENCES `boards`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `board_subscribers` ADD CONSTRAINT `board_subscribers_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `board_subscribers_board_idx` ON `board_subscribers` (`board_id`);--> statement-breakpoint
CREATE INDEX `board_subscribers_user_idx` ON `board_subscribers` (`user_id`);