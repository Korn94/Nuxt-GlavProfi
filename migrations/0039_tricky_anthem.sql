CREATE TABLE `object_groups` (
	`id` serial AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`contact_person` varchar(255),
	`phone` varchar(50),
	`email` varchar(255),
	`inn` varchar(20),
	`comment` text,
	`created_at` datetime DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `object_groups_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `objects` ADD `group_id` bigint unsigned;--> statement-breakpoint
CREATE INDEX `object_groups_name_idx` ON `object_groups` (`name`);--> statement-breakpoint
ALTER TABLE `objects` ADD CONSTRAINT `objects_group_id_object_groups_id_fk` FOREIGN KEY (`group_id`) REFERENCES `object_groups`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `objects_group_idx` ON `objects` (`group_id`);