-- #503: document import. A session holds a text or Markdown document a user is importing into a
-- project, and the candidate requirements the AI provider extracted from it, until they are
-- reviewed and applied. Applied and discarded sessions are deleted, and abandoned ones by a daily
-- job after requel.import.retention-days.
--
-- Keyed by project_id with no foreign key to the project, like project_baselines: DeleteProject
-- removes a project's sessions through DocumentImportStore.deleteForProject. The starter is nulled
-- if that user is ever removed.
CREATE TABLE IF NOT EXISTS `import_sessions` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `project_id` bigint NOT NULL,
  `source_title` varchar(255) NOT NULL,
  `file_name` varchar(255) DEFAULT NULL,
  `media_type` varchar(64) NOT NULL,
  `text` longtext NOT NULL,
  `status` varchar(16) NOT NULL,
  `run_id` varchar(36) DEFAULT NULL,
  `error_summary` varchar(1000) DEFAULT NULL,
  `warnings_json` longtext DEFAULT NULL,
  `created_by_id` bigint DEFAULT NULL,
  `date_created` datetime(6) NOT NULL,
  `date_updated` datetime(6) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_import_sessions_project` (`project_id`, `date_created`),
  KEY `idx_import_sessions_updated` (`date_updated`),
  CONSTRAINT `fk_import_sessions_created_by` FOREIGN KEY (`created_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- One extracted candidate. payload_json is the extraction's JSON for it; edited_payload_json the
-- reviewer's edit. fragment is <type>:<normalized name>, the source link's fragment when applied.
CREATE TABLE IF NOT EXISTS `import_candidates` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `session_id` bigint NOT NULL,
  `ordinal` int NOT NULL,
  `entity_type` varchar(32) NOT NULL,
  `payload_json` longtext NOT NULL,
  `edited_payload_json` longtext DEFAULT NULL,
  `fragment` varchar(255) NOT NULL,
  `fragment_text` longtext DEFAULT NULL,
  `matched_entity_id` bigint DEFAULT NULL,
  `decision` varchar(16) NOT NULL,
  `apply_status` varchar(16) DEFAULT NULL,
  `apply_message` varchar(1000) DEFAULT NULL,
  `applied_entity_id` bigint DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_import_candidates_session` (`session_id`, `ordinal`),
  CONSTRAINT `fk_import_candidates_session` FOREIGN KEY (`session_id`) REFERENCES `import_sessions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
