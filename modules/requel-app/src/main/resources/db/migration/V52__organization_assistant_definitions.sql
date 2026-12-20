-- Issue #370: organization-level assistant definitions, between the bundled definitions and a
-- project's own. An organization's row has project_id NULL and organization_id set; a bundled
-- row has both NULL. forked_from_source records which layer a customization copied (BUNDLED or
-- ORGANIZATION); every existing customization copied a bundled definition.
ALTER TABLE `assistant_definitions` ADD COLUMN `organization_id` BIGINT NULL AFTER `project_id`;
ALTER TABLE `assistant_definitions` ADD COLUMN `forked_from_source` VARCHAR(20) NULL
  AFTER `forked_from_version`;
UPDATE `assistant_definitions` SET `forked_from_source` = 'BUNDLED'
  WHERE `forked_from_version` IS NOT NULL;
ALTER TABLE `assistant_definitions` DROP INDEX `uq_assistant_definitions_key_project`;
ALTER TABLE `assistant_definitions` ADD CONSTRAINT `uq_assistant_definitions_key_owner`
  UNIQUE (`definition_key`, `project_id`, `organization_id`);
CREATE INDEX `idx_assistant_definitions_organization`
  ON `assistant_definitions` (`organization_id`);
