-- Incremental migration to add action ('hide' | 'warn') and contexts scope to user_muted_words
-- Existing rows default to action = 'hide' and all contexts for full backward compatibility.

ALTER TABLE user_muted_words
  ADD COLUMN action TEXT NOT NULL DEFAULT 'hide' CHECK (action IN ('hide', 'warn'));

ALTER TABLE user_muted_words
  ADD COLUMN contexts TEXT NOT NULL DEFAULT '["home","discover","profile","notifications"]';
