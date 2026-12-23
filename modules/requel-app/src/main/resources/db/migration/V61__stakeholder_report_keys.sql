-- #648: stakeholders (SH-) and reports (RP-) get the stable keys the other entities have (V48), so
-- a link to one still works after an import or a restore. As there, the column is nullable and
-- EntityKeyBackfillInitializer keys existing rows at startup.
ALTER TABLE `stakeholders` ADD COLUMN `entity_key` varchar(9) DEFAULT NULL;
ALTER TABLE `stakeholders` ADD CONSTRAINT `uk_stakeholders_entity_key` UNIQUE (`projectordomain_id`, `entity_key`);

ALTER TABLE `reports` ADD COLUMN `entity_key` varchar(9) DEFAULT NULL;
ALTER TABLE `reports` ADD CONSTRAINT `uk_reports_entity_key` UNIQUE (`projectordomain_id`, `entity_key`);
