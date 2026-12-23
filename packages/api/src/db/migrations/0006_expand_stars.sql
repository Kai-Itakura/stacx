CREATE TABLE `star_tags` (
	`star_id` text NOT NULL,
	`tag_id` text NOT NULL,
	PRIMARY KEY(`star_id`, `tag_id`),
	FOREIGN KEY (`star_id`) REFERENCES `stars`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tag_id`) REFERENCES `tags`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `stars` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`project_id` text NOT NULL,
	`situation` text,
	`task` text,
	`action` text,
	`result` text,
	`notes` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
-- ここから手書きのデータ移行（ADR 0009）。
INSERT INTO `stars` (`id`, `user_id`, `project_id`, `situation`, `task`, `action`, `result`, `notes`, `created_at`, `updated_at`)
SELECT
	`id`,
	`user_id`,
	`project_id`,
	CASE WHEN `starred` THEN `s` END,
	CASE WHEN `starred` THEN `t` END,
	CASE WHEN `starred` THEN `a` END,
	CASE WHEN `starred` THEN `r` ELSE `body` END,
	CASE WHEN `starred` THEN `body` END,
	`created_at`,
	max(`updated_at`, coalesce(`log_updated_at`, `updated_at`))
FROM (
	SELECT
		m.`id`,
		m.`user_id`,
		m.`project_id`,
		m.`body`,
		m.`created_at`,
		m.`updated_at`,
		sl.`situation` AS `s`,
		sl.`task` AS `t`,
		sl.`action` AS `a`,
		sl.`result` AS `r`,
		sl.`updated_at` AS `log_updated_at`,
		-- SQLite の trim() は既定で半角スペースしか削らないが、アプリは JS の trim() で空を
		-- 判定する。削る空白類を明示しないと、改行だけの項目を記入済みと読み、本文が Result に
		-- 入らないまま 1 項目も埋まっていない STAR ができる（ADR 0009 がこの規則を置いた理由）。
		-- 4 項目を連結してから両端を削るのは、全項目が空白だけのときだけ空文字になるため。
		trim(
			coalesce(sl.`situation`, '') || coalesce(sl.`task`, '')
				|| coalesce(sl.`action`, '') || coalesce(sl.`result`, ''),
			' ' || char(9) || char(10) || char(11) || char(12) || char(13) || char(160) || char(12288)
		) <> '' AS `starred`
	FROM `memos` m
	LEFT JOIN `star_logs` sl ON sl.`memo_id` = m.`id`
);
--> statement-breakpoint
INSERT INTO `star_tags` (`star_id`, `tag_id`) SELECT `memo_id`, `tag_id` FROM `memo_tags`;
