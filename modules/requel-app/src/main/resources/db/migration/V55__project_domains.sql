-- #516: the domains added to a project, one row per domain key. The name is kept so a domain the
-- server doesn't have (a project imported from elsewhere) still reads by its name.
CREATE TABLE `project_domains` (
  `project_id` BIGINT NOT NULL,
  `domain_key` VARCHAR(100) NOT NULL,
  `domain_name` VARCHAR(255) NOT NULL,
  `domain_version` INT NOT NULL,
  `applied_at` DATETIME(6) NULL,
  `applied_by_id` BIGINT NULL,
  CONSTRAINT `uq_project_domains` UNIQUE (`project_id`, `domain_key`),
  CONSTRAINT `fk_project_domains_project` FOREIGN KEY (`project_id`) REFERENCES `pods` (`id`)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- #516: a hidden domain is no longer offered for adding to a project. Projects leave it at 0.
ALTER TABLE `pods` ADD COLUMN `domain_hidden` BIT(1) NOT NULL DEFAULT b'0';
