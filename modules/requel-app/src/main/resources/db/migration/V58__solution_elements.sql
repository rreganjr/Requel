-- #582: solution elements, the parts of the solution a project builds: a SYSTEM holds CONTAINERs,
-- a CONTAINER holds COMPONENTs, a COMPONENT holds MODULEs and a MODULE holds MODULEs. The level
-- rules are enforced by the commands; the table only keeps the tree (parent_id) consistent.
-- Columns follow the other reviewable, keyed entities (actors after V46 and V48). Names are unique
-- among siblings, case-insensitively, which a unique key on a nullable parent can't express, so
-- the commands check it.
CREATE TABLE `solution_elements` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `date_created` datetime(6) DEFAULT NULL,
  `version` int NOT NULL,
  `text` longtext,
  `name` varchar(255) NOT NULL,
  `kind` varchar(16) NOT NULL,
  `parent_id` bigint DEFAULT NULL,
  `technology` varchar(255) DEFAULT NULL,
  `is_external` bit(1) NOT NULL DEFAULT b'0',
  `created_by_id` bigint NOT NULL,
  `projectordomain_id` bigint NOT NULL,
  `review_status` varchar(16) NOT NULL DEFAULT 'Draft',
  `approved_by_id` bigint DEFAULT NULL,
  `approved_at` datetime(6) DEFAULT NULL,
  `approval_fingerprint` varchar(64) DEFAULT NULL,
  `entity_key` varchar(9) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_solution_elements_entity_key` (`projectordomain_id`, `entity_key`),
  KEY `idx_solution_elements_parent` (`parent_id`),
  KEY `idx_solution_elements_created_by` (`created_by_id`),
  CONSTRAINT `fk_solution_elements_parent` FOREIGN KEY (`parent_id`) REFERENCES `solution_elements` (`id`),
  CONSTRAINT `fk_solution_elements_created_by` FOREIGN KEY (`created_by_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_solution_elements_pod` FOREIGN KEY (`projectordomain_id`) REFERENCES `pods` (`id`),
  CONSTRAINT `fk_solution_elements_approved_by` FOREIGN KEY (`approved_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `solution_elements_annotations` (
  `solution_element_impl_id` bigint NOT NULL,
  `annotations_id` bigint NOT NULL,
  PRIMARY KEY (`solution_element_impl_id`, `annotations_id`),
  KEY `idx_solution_elements_annotations_annotation` (`annotations_id`),
  CONSTRAINT `fk_solution_elements_annotations_annotation` FOREIGN KEY (`annotations_id`) REFERENCES `annotations` (`id`),
  CONSTRAINT `fk_solution_elements_annotations_element` FOREIGN KEY (`solution_element_impl_id`) REFERENCES `solution_elements` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `solution_elements_glossary_terms` (
  `solution_element_impl_id` bigint NOT NULL,
  `glossary_terms_id` bigint NOT NULL,
  PRIMARY KEY (`solution_element_impl_id`, `glossary_terms_id`),
  KEY `idx_solution_elements_glossary_terms_term` (`glossary_terms_id`),
  CONSTRAINT `fk_solution_elements_glossary_terms_term` FOREIGN KEY (`glossary_terms_id`) REFERENCES `terms` (`id`),
  CONSTRAINT `fk_solution_elements_glossary_terms_element` FOREIGN KEY (`solution_element_impl_id`) REFERENCES `solution_elements` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
