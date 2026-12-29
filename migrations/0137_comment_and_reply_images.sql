ALTER TABLE comments ADD COLUMN images_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE comment_replies ADD COLUMN images_json TEXT NOT NULL DEFAULT '[]';
