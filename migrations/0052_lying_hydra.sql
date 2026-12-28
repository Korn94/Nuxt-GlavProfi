-- Приоритет задачи: 10-балльная шкала (1..10) вместо enum low/medium/high/urgent.
-- Прямой MODIFY varchar → int превратил бы строки в 0, поэтому переносим значения
-- через промежуточную колонку: low→2, medium→5, high→8, urgent→10 (остальное → 5).
ALTER TABLE `boards_tasks` ADD COLUMN `priority_level` int NOT NULL DEFAULT 5;--> statement-breakpoint
UPDATE `boards_tasks` SET `priority_level` = CASE
  WHEN `priority` = 'low' THEN 2
  WHEN `priority` = 'medium' THEN 5
  WHEN `priority` = 'high' THEN 8
  WHEN `priority` = 'urgent' THEN 10
  -- В varchar-колонку уже могли попасть числовые значения от нового кода — сохраняем их (1..10)
  WHEN `priority` REGEXP '^[0-9]+$' THEN LEAST(GREATEST(CAST(`priority` AS SIGNED), 1), 10)
  ELSE 5
END;--> statement-breakpoint
ALTER TABLE `boards_tasks` DROP INDEX `priority_idx`;--> statement-breakpoint
ALTER TABLE `boards_tasks` DROP COLUMN `priority`;--> statement-breakpoint
ALTER TABLE `boards_tasks` CHANGE COLUMN `priority_level` `priority` int NOT NULL DEFAULT 5;--> statement-breakpoint
CREATE INDEX `priority_idx` ON `boards_tasks` (`priority`);