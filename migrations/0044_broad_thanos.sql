ALTER TABLE `partners` ADD `type` varchar(30) DEFAULT 'realtor' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `phone` varchar(20);--> statement-breakpoint
ALTER TABLE `users` ADD CONSTRAINT `users_phone_uq` UNIQUE(`phone`);