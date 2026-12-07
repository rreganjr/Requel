-- Issue #514: domains. A domain is a row in pods (type com.rreganjr.requel.project.impl.DomainImpl)
-- with a key, unique among domains, and its own content version (pods.version is the optimistic
-- lock). Its questions form a tree: a top-level question has parent_option_id NULL, and a question
-- an option raises has that option as its parent. An option's bundle is the domain entities it
-- adds, by type and id; the base set is the domain's entities in no bundle.
ALTER TABLE `pods` ADD COLUMN `domain_key` VARCHAR(100) NULL;
ALTER TABLE `pods` ADD COLUMN `domain_version` INT NULL;
ALTER TABLE `pods` ADD CONSTRAINT `uq_pods_domain_key` UNIQUE (`domain_key`);

CREATE TABLE `domain_questions` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `domain_id` BIGINT NOT NULL,
  `parent_option_id` BIGINT NULL,
  `ordinal` INT NOT NULL,
  `text` LONGTEXT NOT NULL,
  `severity` VARCHAR(20) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_domain_questions_domain` (`domain_id`),
  KEY `idx_domain_questions_parent_option` (`parent_option_id`),
  CONSTRAINT `fk_domain_questions_domain` FOREIGN KEY (`domain_id`) REFERENCES `pods` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `domain_options` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `question_id` BIGINT NOT NULL,
  `ordinal` INT NOT NULL,
  `text` LONGTEXT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_domain_options_question` (`question_id`),
  CONSTRAINT `fk_domain_options_question` FOREIGN KEY (`question_id`)
    REFERENCES `domain_questions` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE `domain_questions` ADD CONSTRAINT `fk_domain_questions_parent_option`
  FOREIGN KEY (`parent_option_id`) REFERENCES `domain_options` (`id`);

CREATE TABLE `domain_option_entities` (
  `option_id` BIGINT NOT NULL,
  `entity_type` VARCHAR(20) NOT NULL,
  `entity_id` BIGINT NOT NULL,
  PRIMARY KEY (`option_id`, `entity_type`, `entity_id`),
  CONSTRAINT `fk_domain_option_entities_option` FOREIGN KEY (`option_id`)
    REFERENCES `domain_options` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
