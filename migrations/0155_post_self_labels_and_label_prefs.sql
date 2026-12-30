-- Incremental non-destructive migration for structured post self-labels and per-label user display preferences.
-- Preserves existing content_warning, is_sensitive, always_expand_cw, and media_display_mode columns for full backward compatibility.

ALTER TABLE posts ADD COLUMN self_labels_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE scheduled_posts ADD COLUMN self_labels_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE user_post_drafts ADD COLUMN self_labels_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE users ADD COLUMN label_preferences_json TEXT NOT NULL DEFAULT '{}';
