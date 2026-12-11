-- #583: relationships between actors and solution elements. Each end is two nullable foreign
-- keys, one to actors and one to solution_elements; the commands set exactly one of each pair,
-- keep one relationship per direction and refuse an end inside the other. Columns follow the
-- other reviewable, keyed entities; a relationship has no name of its own.
CREATE TABLE `model_relationships` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `date_created` datetime(6) DEFAULT NULL,
  `version` int NOT NULL,
  `text` longtext,
  `from_actor_id` bigint DEFAULT NULL,
  `from_element_id` bigint DEFAULT NULL,
  `to_actor_id` bigint DEFAULT NULL,
  `to_element_id` bigint DEFAULT NULL,
  `technology` varchar(255) DEFAULT NULL,
  `created_by_id` bigint NOT NULL,
  `projectordomain_id` bigint NOT NULL,
  `review_status` varchar(16) NOT NULL DEFAULT 'Draft',
  `approved_by_id` bigint DEFAULT NULL,
  `approved_at` datetime(6) DEFAULT NULL,
  `approval_fingerprint` varchar(64) DEFAULT NULL,
  `entity_key` varchar(9) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_model_relationships_entity_key` (`projectordomain_id`, `entity_key`),
  KEY `idx_model_relationships_from_actor` (`from_actor_id`),
  KEY `idx_model_relationships_from_element` (`from_element_id`),
  KEY `idx_model_relationships_to_actor` (`to_actor_id`),
  KEY `idx_model_relationships_to_element` (`to_element_id`),
  KEY `idx_model_relationships_created_by` (`created_by_id`),
  CONSTRAINT `fk_model_relationships_from_actor` FOREIGN KEY (`from_actor_id`) REFERENCES `actors` (`id`),
  CONSTRAINT `fk_model_relationships_from_element` FOREIGN KEY (`from_element_id`) REFERENCES `solution_elements` (`id`),
  CONSTRAINT `fk_model_relationships_to_actor` FOREIGN KEY (`to_actor_id`) REFERENCES `actors` (`id`),
  CONSTRAINT `fk_model_relationships_to_element` FOREIGN KEY (`to_element_id`) REFERENCES `solution_elements` (`id`),
  CONSTRAINT `fk_model_relationships_created_by` FOREIGN KEY (`created_by_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_model_relationships_pod` FOREIGN KEY (`projectordomain_id`) REFERENCES `pods` (`id`),
  CONSTRAINT `fk_model_relationships_approved_by` FOREIGN KEY (`approved_by_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `model_relationship_use_cases` (
  `relationship_id` bigint NOT NULL,
  `use_case_id` bigint NOT NULL,
  PRIMARY KEY (`relationship_id`, `use_case_id`),
  KEY `idx_model_relationship_use_cases_use_case` (`use_case_id`),
  CONSTRAINT `fk_model_relationship_use_cases_relationship` FOREIGN KEY (`relationship_id`) REFERENCES `model_relationships` (`id`),
  CONSTRAINT `fk_model_relationship_use_cases_use_case` FOREIGN KEY (`use_case_id`) REFERENCES `usecases` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `model_relationships_annotations` (
  `model_relationship_impl_id` bigint NOT NULL,
  `annotations_id` bigint NOT NULL,
  PRIMARY KEY (`model_relationship_impl_id`, `annotations_id`),
  KEY `idx_model_relationships_annotations_annotation` (`annotations_id`),
  CONSTRAINT `fk_model_relationships_annotations_annotation` FOREIGN KEY (`annotations_id`) REFERENCES `annotations` (`id`),
  CONSTRAINT `fk_model_relationships_annotations_relationship` FOREIGN KEY (`model_relationship_impl_id`) REFERENCES `model_relationships` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `model_relationships_glossary_terms` (
  `model_relationship_impl_id` bigint NOT NULL,
  `glossary_terms_id` bigint NOT NULL,
  PRIMARY KEY (`model_relationship_impl_id`, `glossary_terms_id`),
  KEY `idx_model_relationships_glossary_terms_term` (`glossary_terms_id`),
  CONSTRAINT `fk_model_relationships_glossary_terms_term` FOREIGN KEY (`glossary_terms_id`) REFERENCES `terms` (`id`),
  CONSTRAINT `fk_model_relationships_glossary_terms_relationship` FOREIGN KEY (`model_relationship_impl_id`) REFERENCES `model_relationships` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
