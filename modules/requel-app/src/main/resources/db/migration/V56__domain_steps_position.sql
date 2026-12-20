-- #581: a UseDomainStepsPosition names the domain scenario whose steps it would give a project
-- scenario, by the scenario's name; domain_key and domain_version (V54) name the domain.
ALTER TABLE `positions` ADD COLUMN `domain_scenario_name` VARCHAR(255) NULL;
