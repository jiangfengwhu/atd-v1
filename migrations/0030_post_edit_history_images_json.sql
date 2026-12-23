-- Add previous_images_json column to post_edit_history for multi-image snapshot support
ALTER TABLE post_edit_history ADD COLUMN previous_images_json TEXT NOT NULL DEFAULT '[]';
