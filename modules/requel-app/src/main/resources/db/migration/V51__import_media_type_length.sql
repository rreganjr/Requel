-- #563: Word documents import too, and their media type
-- (application/vnd.openxmlformats-officedocument.wordprocessingml.document) is 71 characters,
-- longer than the 64 V49 allowed. The session stores the uploaded type; its text is the
-- document read into Markdown.
ALTER TABLE `import_sessions`
  MODIFY COLUMN `media_type` varchar(128) NOT NULL;
