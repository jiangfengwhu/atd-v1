-- Incremental idempotent migration for DM FTS5 trigram full-text search
-- and composite descending B-Tree indexes for cursor pushdown and sorting.

CREATE VIRTUAL TABLE IF NOT EXISTS direct_messages_fts USING fts5(
  content,
  content='direct_messages',
  content_rowid='rowid',
  tokenize='trigram'
);

CREATE TRIGGER IF NOT EXISTS trg_direct_messages_fts_ai
AFTER INSERT ON direct_messages
WHEN NEW.recalled_at IS NULL AND NEW.content != ''
BEGIN
  INSERT INTO direct_messages_fts(rowid, content)
  VALUES (NEW.rowid, NEW.content);
END;

CREATE TRIGGER IF NOT EXISTS trg_direct_messages_fts_ad
AFTER DELETE ON direct_messages
WHEN OLD.recalled_at IS NULL AND OLD.content != ''
BEGIN
  INSERT INTO direct_messages_fts(direct_messages_fts, rowid, content)
  VALUES ('delete', OLD.rowid, OLD.content);
END;

CREATE TRIGGER IF NOT EXISTS trg_direct_messages_fts_au
AFTER UPDATE OF content, recalled_at ON direct_messages
BEGIN
  INSERT INTO direct_messages_fts(direct_messages_fts, rowid, content)
  SELECT 'delete', OLD.rowid, OLD.content
  WHERE OLD.recalled_at IS NULL AND OLD.content != '';

  INSERT INTO direct_messages_fts(rowid, content)
  SELECT NEW.rowid, NEW.content
  WHERE NEW.recalled_at IS NULL AND NEW.content != '';
END;

-- Idempotent backfill of active non-recalled direct messages
INSERT INTO direct_messages_fts(direct_messages_fts) VALUES ('delete-all');

INSERT INTO direct_messages_fts(rowid, content)
SELECT rowid, content
FROM direct_messages
WHERE recalled_at IS NULL AND content != '';

-- Composite descending indexes for receiver-side cursor pushdown and single-conversation DESC ordering
CREATE INDEX IF NOT EXISTS idx_dm_receiver_created_id
  ON direct_messages (receiver_id, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_dm_conv_created_desc_id
  ON direct_messages (conversation_key, created_at DESC, id DESC);
