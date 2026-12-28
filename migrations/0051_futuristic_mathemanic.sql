DROP TABLE `boards_activity_log`;--> statement-breakpoint
DROP TABLE `boards_attachments`;--> statement-breakpoint
DROP TABLE `boards_tags`;--> statement-breakpoint
DROP TABLE `boards_tasks_tags`;--> statement-breakpoint
ALTER TABLE `boards_comments` DROP FOREIGN KEY `boards_comments_parent_id_boards_comments_id_fk`;
--> statement-breakpoint
ALTER TABLE `boards_subtasks` DROP FOREIGN KEY `boards_subtasks_parent_id_boards_subtasks_id_fk`;
--> statement-breakpoint
DROP INDEX `type_idx` ON `boards`;--> statement-breakpoint
DROP INDEX `comment_parent_idx` ON `boards_comments`;--> statement-breakpoint
DROP INDEX `parent_idx` ON `boards_subtasks`;--> statement-breakpoint
DROP INDEX `status_idx` ON `boards_tasks`;--> statement-breakpoint
DROP INDEX `subtask_order_idx` ON `boards_subtasks`;--> statement-breakpoint
CREATE INDEX `subtask_order_idx` ON `boards_subtasks` (`task_id`,`order`);--> statement-breakpoint
ALTER TABLE `boards` DROP COLUMN `type`;--> statement-breakpoint
ALTER TABLE `boards_comments` DROP COLUMN `parent_id`;--> statement-breakpoint
ALTER TABLE `boards_subtasks` DROP COLUMN `parent_id`;--> statement-breakpoint
ALTER TABLE `boards_tasks` DROP COLUMN `status`;