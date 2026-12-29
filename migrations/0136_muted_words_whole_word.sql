-- Incremental migration to add whole_word matching mode to user_muted_words.
-- Existing rows default to whole_word = 0 (substring matching) for full backward compatibility.

ALTER TABLE user_muted_words
  ADD COLUMN whole_word INTEGER NOT NULL DEFAULT 0;
