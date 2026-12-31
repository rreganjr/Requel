-- #649: a project's baseline history can be exported and imported.
--
-- created_by_name keeps the username of who took a baseline, for one imported from a server whose
-- user has no account here, and for a user who is later removed. date_imported is when a baseline
-- came from an archive; the user ids in its XML may be another server's, so a restore doesn't look
-- them up here.
ALTER TABLE `project_baselines`
  ADD COLUMN `created_by_name` varchar(255) DEFAULT NULL,
  ADD COLUMN `date_imported` datetime(6) DEFAULT NULL;

UPDATE `project_baselines` b JOIN `users` u ON u.`id` = b.`created_by_id`
  SET b.`created_by_name` = u.`username`;
