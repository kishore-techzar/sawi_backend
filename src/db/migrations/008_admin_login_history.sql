CREATE TABLE IF NOT EXISTS admin_login_history (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  admin_id INT NOT NULL,
  ip_address VARCHAR(64) NULL,
  user_agent VARCHAR(500) NULL,
  status ENUM('success', 'failed') NOT NULL DEFAULT 'success',
  failure_reason VARCHAR(255) NULL,
  logged_in_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_admin_login_history_admin_id (admin_id),
  INDEX idx_admin_login_history_logged_in_at (logged_in_at),
  CONSTRAINT fk_admin_login_history_admin
    FOREIGN KEY (admin_id) REFERENCES admins (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE admin_login_history
  ADD COLUMN location VARCHAR(150) NULL AFTER ip_address;