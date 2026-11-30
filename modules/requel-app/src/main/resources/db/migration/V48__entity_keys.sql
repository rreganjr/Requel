-- #542: stable keys that a commit, test, task list or emitted spec can cite, such as GO-7Q2K9M.
-- A key is a two-letter type prefix, a hyphen and six random Crockford base32 characters, unique
-- per project and type. scenarios holds both scenarios (SC-) and steps (SP-), so one constraint
-- covers both. The column is nullable: the entity draws its key when it is first saved, and
-- EntityKeyBackfillInitializer keys existing rows at startup (random keys can't be generated
-- safely in SQL, because a clash would fail the migration). A unique index allows repeated
-- nulls in MySQL.
ALTER TABLE `goals` ADD COLUMN `entity_key` varchar(9) DEFAULT NULL;
ALTER TABLE `goals` ADD CONSTRAINT `uk_goals_entity_key` UNIQUE (`projectordomain_id`, `entity_key`);

ALTER TABLE `stories` ADD COLUMN `entity_key` varchar(9) DEFAULT NULL;
ALTER TABLE `stories` ADD CONSTRAINT `uk_stories_entity_key` UNIQUE (`projectordomain_id`, `entity_key`);

ALTER TABLE `actors` ADD COLUMN `entity_key` varchar(9) DEFAULT NULL;
ALTER TABLE `actors` ADD CONSTRAINT `uk_actors_entity_key` UNIQUE (`projectordomain_id`, `entity_key`);

ALTER TABLE `usecases` ADD COLUMN `entity_key` varchar(9) DEFAULT NULL;
ALTER TABLE `usecases` ADD CONSTRAINT `uk_usecases_entity_key` UNIQUE (`projectordomain_id`, `entity_key`);

ALTER TABLE `scenarios` ADD COLUMN `entity_key` varchar(9) DEFAULT NULL;
ALTER TABLE `scenarios` ADD CONSTRAINT `uk_scenarios_entity_key` UNIQUE (`projectordomain_id`, `entity_key`);

ALTER TABLE `terms` ADD COLUMN `entity_key` varchar(9) DEFAULT NULL;
ALTER TABLE `terms` ADD CONSTRAINT `uk_terms_entity_key` UNIQUE (`projectordomain_id`, `entity_key`);
