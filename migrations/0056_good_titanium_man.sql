CREATE TABLE `user_notifications` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`category` varchar(32) NOT NULL,
	`type` varchar(64) NOT NULL,
	`title` varchar(255) NOT NULL,
	`body` text,
	`link` varchar(512),
	`payload` json,
	`source_type` varchar(40),
	`source_id` varchar(64),
	`dedupe_key` varchar(128),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`read_at` datetime,
	CONSTRAINT `user_notifications_id` PRIMARY KEY(`id`),
	CONSTRAINT `un_user_dedupe_uq` UNIQUE(`user_id`,`dedupe_key`)
);
--> statement-breakpoint
ALTER TABLE `user_notifications` ADD CONSTRAINT `user_notifications_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `un_user_created_idx` ON `user_notifications` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `un_user_read_idx` ON `user_notifications` (`user_id`,`read_at`);--> statement-breakpoint
CREATE INDEX `un_user_cat_read_idx` ON `user_notifications` (`user_id`,`category`,`read_at`);