-- #647: a domain question answered in writing has no options. answer_field is what its answer fills in an
-- item offered for review; null when the answer is only kept with the question.
ALTER TABLE `domain_questions` ADD COLUMN `open_text` BIT(1) NOT NULL DEFAULT b'0';
ALTER TABLE `domain_questions` ADD COLUMN `answer_field` VARCHAR(40) NULL;

-- #647: an AnswerDomainQuestionPosition names its question by the domain's key (V54) and the question's id,
-- and keeps what the answer fills and the key of the item it filled. The answer is the position's text.
ALTER TABLE `positions` ADD COLUMN `domain_question_ref` VARCHAR(100) NULL;
ALTER TABLE `positions` ADD COLUMN `domain_answer_field` VARCHAR(40) NULL;
ALTER TABLE `positions` ADD COLUMN `domain_answer_item_key` VARCHAR(9) NULL;
CREATE INDEX `idx_positions_domain_question` ON `positions` (`domain_key`, `domain_question_ref`);
