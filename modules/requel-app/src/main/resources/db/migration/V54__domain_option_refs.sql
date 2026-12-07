-- #515: an option's ref, the name an ApplyDomainOptionPosition uses for it: the option's id in the
-- domain file, or its place in the file (q1/o2/q1/o1) when it has none. Nullable: a domain loaded
-- before this has rows without it, and the loader fills them from the file at the same version.
ALTER TABLE `domain_options` ADD COLUMN `option_ref` VARCHAR(100) NULL;

-- #515: an ApplyDomainOptionPosition names the option it applies by the domain's key, the version
-- its question was raised from, and the option's ref.
ALTER TABLE `positions` ADD COLUMN `domain_key` VARCHAR(100) NULL;
ALTER TABLE `positions` ADD COLUMN `domain_version` INT NULL;
ALTER TABLE `positions` ADD COLUMN `domain_option_ref` VARCHAR(100) NULL;
CREATE INDEX `idx_positions_domain_option` ON `positions` (`domain_key`, `domain_option_ref`);
