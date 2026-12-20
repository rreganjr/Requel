-- #578: the scenarios that realize a story (its acceptance criteria), in the order they were added.
-- Owned by the story; deleting a scenario unlinks it first (DeleteScenarioCommandImpl).
CREATE TABLE `story_scenarios` (
  `story_id` BIGINT NOT NULL,
  `scenario_id` BIGINT NOT NULL,
  `scenario_index` INT NOT NULL,
  PRIMARY KEY (`story_id`, `scenario_index`),
  KEY `idx_story_scenarios_scenario` (`scenario_id`),
  CONSTRAINT `fk_story_scenarios_story` FOREIGN KEY (`story_id`) REFERENCES `stories` (`id`),
  CONSTRAINT `fk_story_scenarios_scenario` FOREIGN KEY (`scenario_id`) REFERENCES `scenarios` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
