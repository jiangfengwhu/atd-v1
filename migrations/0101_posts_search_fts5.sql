-- Incremental idempotent migration for posts FTS5 trigram full-text search.
-- Indexes posts(content, tags_json) using an external-content FTS5 virtual table
-- so keyword searches (>= 3 Unicode code points) can narrow candidates via posts_fts
-- before COUNT(*) OVER() and sorting, without duplicating post bodies.

CREATE VIRTUAL TABLE IF NOT EXISTS posts_fts USING fts5(
  content,
  tags_json,
  content='posts',
  content_rowid='rowid',
  tokenize='trigram'
);

CREATE TRIGGER IF NOT EXISTS trg_posts_fts_ai
AFTER INSERT ON posts
BEGIN
  INSERT INTO posts_fts(rowid, content, tags_json)
  VALUES (NEW.rowid, NEW.content, NEW.tags_json);
END;

CREATE TRIGGER IF NOT EXISTS trg_posts_fts_ad
AFTER DELETE ON posts
BEGIN
  INSERT INTO posts_fts(posts_fts, rowid, content, tags_json)
  VALUES ('delete', OLD.rowid, OLD.content, OLD.tags_json);
END;

CREATE TRIGGER IF NOT EXISTS trg_posts_fts_au
AFTER UPDATE OF content, tags_json ON posts
BEGIN
  INSERT INTO posts_fts(posts_fts, rowid, content, tags_json)
  VALUES ('delete', OLD.rowid, OLD.content, OLD.tags_json);

  INSERT INTO posts_fts(rowid, content, tags_json)
  VALUES (NEW.rowid, NEW.content, NEW.tags_json);
END;

-- Idempotent full backfill of existing posts
INSERT INTO posts_fts(posts_fts) VALUES ('delete-all');

INSERT INTO posts_fts(rowid, content, tags_json)
SELECT rowid, content, tags_json
FROM posts;
