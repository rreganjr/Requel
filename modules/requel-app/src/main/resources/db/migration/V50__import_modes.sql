-- #511: an import session either extracts the requirements a document states (EXTRACT, #503) or
-- proposes the requirements a rough idea implies (PROPOSE). Existing sessions are extractions.
-- A proposed candidate the model inferred, rather than quoted from the idea, keeps the assumption
-- the model stated.
ALTER TABLE `import_sessions`
  ADD COLUMN `mode` varchar(16) NOT NULL DEFAULT 'EXTRACT' AFTER `project_id`;

ALTER TABLE `import_candidates`
  ADD COLUMN `assumption` varchar(2000) DEFAULT NULL AFTER `fragment_text`;
