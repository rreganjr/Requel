-- #611: whether an actor is a person or another system (PERSON or SYSTEM). Null means nobody has
-- chosen, and reads as a person; every existing actor starts there. It stays nullable so that a
-- domain update can fill in a kind nobody chose and still keep a PERSON someone did.
ALTER TABLE `actors` ADD COLUMN `kind` varchar(16) DEFAULT NULL;
