-- #501: review status and approval for goals, stories, use cases, scenarios, actors and glossary
-- terms.
--
-- stakeholder_permissions.permission_type was enum('Delete','Edit','Grant') from V1, which rejects
-- the new Approve permission. A varchar keeps the Java enum the only list of values, as V23 did
-- for goal_relations.relation_type. Existing rows and the unique key are unchanged. The Approve
-- rows themselves, and granting them on existing projects, are done at startup by
-- StakeholderPermissionsInitializer, like the earlier permission backfills.
ALTER TABLE `stakeholder_permissions` MODIFY `permission_type` varchar(32) NOT NULL;

-- Each reviewable table gets the status and the approval record: who approved, when, and a
-- SHA-256 hex fingerprint of the wording approved. Every existing row is a Draft with no approval.
-- scenarios also holds steps (single-table inheritance); a step keeps the Draft default and is
-- never approved. The approver is nulled if that user is ever removed, which reads as "unknown".
ALTER TABLE `goals` ADD COLUMN `review_status` varchar(16) NOT NULL DEFAULT 'Draft';
ALTER TABLE `goals` ADD COLUMN `approved_by_id` bigint DEFAULT NULL;
ALTER TABLE `goals` ADD COLUMN `approved_at` datetime(6) DEFAULT NULL;
ALTER TABLE `goals` ADD COLUMN `approval_fingerprint` varchar(64) DEFAULT NULL;
ALTER TABLE `goals` ADD CONSTRAINT `fk_goals_approved_by` FOREIGN KEY (`approved_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL;

ALTER TABLE `stories` ADD COLUMN `review_status` varchar(16) NOT NULL DEFAULT 'Draft';
ALTER TABLE `stories` ADD COLUMN `approved_by_id` bigint DEFAULT NULL;
ALTER TABLE `stories` ADD COLUMN `approved_at` datetime(6) DEFAULT NULL;
ALTER TABLE `stories` ADD COLUMN `approval_fingerprint` varchar(64) DEFAULT NULL;
ALTER TABLE `stories` ADD CONSTRAINT `fk_stories_approved_by` FOREIGN KEY (`approved_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL;

ALTER TABLE `usecases` ADD COLUMN `review_status` varchar(16) NOT NULL DEFAULT 'Draft';
ALTER TABLE `usecases` ADD COLUMN `approved_by_id` bigint DEFAULT NULL;
ALTER TABLE `usecases` ADD COLUMN `approved_at` datetime(6) DEFAULT NULL;
ALTER TABLE `usecases` ADD COLUMN `approval_fingerprint` varchar(64) DEFAULT NULL;
ALTER TABLE `usecases` ADD CONSTRAINT `fk_usecases_approved_by` FOREIGN KEY (`approved_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL;

ALTER TABLE `scenarios` ADD COLUMN `review_status` varchar(16) NOT NULL DEFAULT 'Draft';
ALTER TABLE `scenarios` ADD COLUMN `approved_by_id` bigint DEFAULT NULL;
ALTER TABLE `scenarios` ADD COLUMN `approved_at` datetime(6) DEFAULT NULL;
ALTER TABLE `scenarios` ADD COLUMN `approval_fingerprint` varchar(64) DEFAULT NULL;
ALTER TABLE `scenarios` ADD CONSTRAINT `fk_scenarios_approved_by` FOREIGN KEY (`approved_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL;

ALTER TABLE `actors` ADD COLUMN `review_status` varchar(16) NOT NULL DEFAULT 'Draft';
ALTER TABLE `actors` ADD COLUMN `approved_by_id` bigint DEFAULT NULL;
ALTER TABLE `actors` ADD COLUMN `approved_at` datetime(6) DEFAULT NULL;
ALTER TABLE `actors` ADD COLUMN `approval_fingerprint` varchar(64) DEFAULT NULL;
ALTER TABLE `actors` ADD CONSTRAINT `fk_actors_approved_by` FOREIGN KEY (`approved_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL;

ALTER TABLE `terms` ADD COLUMN `review_status` varchar(16) NOT NULL DEFAULT 'Draft';
ALTER TABLE `terms` ADD COLUMN `approved_by_id` bigint DEFAULT NULL;
ALTER TABLE `terms` ADD COLUMN `approved_at` datetime(6) DEFAULT NULL;
ALTER TABLE `terms` ADD COLUMN `approval_fingerprint` varchar(64) DEFAULT NULL;
ALTER TABLE `terms` ADD CONSTRAINT `fk_terms_approved_by` FOREIGN KEY (`approved_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL;
