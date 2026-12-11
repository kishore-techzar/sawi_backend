-- Migration 016: Add user_name_changes tracking
-- Users now have a single name (users.name), editable up to 3 times per 30 days.

CREATE TABLE IF NOT EXISTS user_name_changes (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  old_name VARCHAR(255) NOT NULL,
  new_name VARCHAR(255) NOT NULL,
  changed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_name_changes_user_date (user_id, changed_at),
  CONSTRAINT fk_user_name_changes_user
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
