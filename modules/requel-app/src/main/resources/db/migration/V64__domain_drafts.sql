-- #646: a domain being edited in the app. content is a domain file, as an upload has it, and publishing
-- loads it like one. One draft per domain, by its key: the domain's own row is replaced by each version.
-- base_version is the version the draft started from; revision is its optimistic lock.
CREATE TABLE `domain_drafts` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `domain_key` VARCHAR(100) NOT NULL,
  `base_version` INT NOT NULL,
  `revision` INT NOT NULL,
  `content` LONGTEXT NOT NULL,
  `updated_at` DATETIME(6) NOT NULL,
  `updated_by_id` BIGINT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `uq_domain_drafts_key` UNIQUE (`domain_key`),
  CONSTRAINT `fk_domain_drafts_updated_by` FOREIGN KEY (`updated_by_id`) REFERENCES `users` (`id`)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- #646: a question's id in the domain file, as option_ref (V54) is an option's. Null when it has none.
ALTER TABLE `domain_questions` ADD COLUMN `question_ref` VARCHAR(100) NULL;
