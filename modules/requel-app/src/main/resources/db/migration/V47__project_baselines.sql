-- #500: project baselines. A baseline is a stored copy of the project's XML export, gzipped, taken
-- by hand (MANUAL), by the daily job when the project changed (DAILY), or before an import writes
-- over the project (PRE_IMPORT).
--
-- Keyed by project_id with no foreign key to the project, like ignored_findings: DeleteProject
-- removes a project's baselines through BaselineStore.deleteForProject. The taker is nulled if that
-- user is ever removed, which reads as "unknown"; an automatic baseline has none.
--
-- content_fingerprint is the Emit fingerprint (#275), shown so an emitted spec can be matched to a
-- baseline. export_sha256 is the SHA-256 of the uncompressed export, which the daily job compares.
-- size_bytes is the gzipped size.
CREATE TABLE IF NOT EXISTS `project_baselines` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `project_id` bigint NOT NULL,
  `name` varchar(255) DEFAULT NULL,
  `trigger_type` varchar(16) NOT NULL,
  `created_by_id` bigint DEFAULT NULL,
  `date_created` datetime(6) NOT NULL,
  `content_fingerprint` varchar(64) DEFAULT NULL,
  `export_sha256` char(64) NOT NULL,
  `size_bytes` bigint NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_project_baselines_project` (`project_id`, `date_created`),
  CONSTRAINT `fk_project_baselines_created_by` FOREIGN KEY (`created_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- The gzipped XML, in its own table so listing baselines never reads the blobs.
CREATE TABLE IF NOT EXISTS `project_baseline_contents` (
  `baseline_id` bigint NOT NULL,
  `xml_gz` longblob NOT NULL,
  PRIMARY KEY (`baseline_id`),
  CONSTRAINT `fk_project_baseline_contents_baseline` FOREIGN KEY (`baseline_id`) REFERENCES `project_baselines` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
