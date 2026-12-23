-- #613: a MergeAllStepsPosition's merges, in the order they are made. Each row is one merge of two
-- steps in a row, by name, as a MergeStepsPosition keeps its one. They go with their position.
CREATE TABLE `position_step_merges` (
  `position_id` bigint NOT NULL,
  `ordinal` int NOT NULL,
  `proposed_name` varchar(255) NOT NULL,
  `expected_name` varchar(255) NOT NULL,
  `expected_second_name` varchar(255) NOT NULL,
  PRIMARY KEY (`position_id`, `ordinal`),
  CONSTRAINT `fk_position_step_merges_position` FOREIGN KEY (`position_id`)
    REFERENCES `positions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
