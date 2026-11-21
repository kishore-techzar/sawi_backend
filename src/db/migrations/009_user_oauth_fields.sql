ALTER TABLE users
  MODIFY COLUMN password_hash VARCHAR(255) NULL,
  MODIFY COLUMN phone VARCHAR(20) NULL,
  ADD COLUMN provider_id VARCHAR(255) NULL AFTER auth_provider,
  ADD COLUMN avatar_url TEXT NULL AFTER phone,
  ADD INDEX idx_users_provider (auth_provider, provider_id);