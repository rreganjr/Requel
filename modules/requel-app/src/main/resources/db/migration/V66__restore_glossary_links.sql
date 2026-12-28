-- #653: a glossary term kept only one of two linked model elements, or relationships, that have the
-- same type and name, such as an "API" container in each of two systems. The other one still lists
-- the term, but is missing from the term's own list, terms_referers. This puts back the row of every
-- element and relationship that lists a term and is missing from it. No other type can share a name
-- in a project, so nothing else is affected.
INSERT INTO terms_referers (term_id, referer_type, referer_id)
SELECT l.glossary_terms_id, 'com.rreganjr.requel.project.SolutionElement', l.solution_element_impl_id
  FROM solution_elements_glossary_terms l
  LEFT JOIN terms_referers r ON r.term_id = l.glossary_terms_id
       AND r.referer_type = 'com.rreganjr.requel.project.SolutionElement'
       AND r.referer_id = l.solution_element_impl_id
 WHERE r.term_id IS NULL;

INSERT INTO terms_referers (term_id, referer_type, referer_id)
SELECT l.glossary_terms_id, 'com.rreganjr.requel.project.ModelRelationship', l.model_relationship_impl_id
  FROM model_relationships_glossary_terms l
  LEFT JOIN terms_referers r ON r.term_id = l.glossary_terms_id
       AND r.referer_type = 'com.rreganjr.requel.project.ModelRelationship'
       AND r.referer_id = l.model_relationship_impl_id
 WHERE r.term_id IS NULL;
