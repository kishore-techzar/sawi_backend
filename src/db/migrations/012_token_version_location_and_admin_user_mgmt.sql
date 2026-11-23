-- =============================================================================
-- Migration: 012_token_version_location_and_admin_user_mgmt.sql
-- Description:
--   1. Add token_version to users table for instant session invalidation
--   2. Add suspension_reason, suspended_at, suspended_by to users
--   3. Create user_profiles table with area_name, lat, lng for Near Me search
--   4. Create user_warnings table for admin warnings
-- =============================================================================

-- 1. Modify users table
ALTER TABLE users
  ADD COLUMN token_version INT UNSIGNED NOT NULL DEFAULT 1 AFTER status,
  ADD COLUMN suspended_at DATETIME NULL AFTER token_version,
  ADD COLUMN suspended_by BIGINT UNSIGNED NULL AFTER suspended_at,
  ADD COLUMN suspension_reason TEXT NULL AFTER suspended_by,
  MODIFY COLUMN status ENUM('active','blocked','suspended','deleted') NOT NULL DEFAULT 'active';

-- 2. User Profiles with Geo Coordinates & Area Name
CREATE TABLE IF NOT EXISTS user_profiles (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL UNIQUE,
  emirate ENUM('Abu Dhabi', 'Dubai', 'Sharjah', 'Ajman', 'Umm Al Quwain', 'Ras Al Khaimah', 'Fujairah') NULL,
  city VARCHAR(100) NULL,
  area_name VARCHAR(150) NULL,
  lat DECIMAL(10, 8) NULL,
  lng DECIMAL(11, 8) NULL,
  address_line1 VARCHAR(255) NULL,
  address_line2 VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_user_profiles_emirate (emirate),
  KEY idx_user_profiles_coords (lat, lng),
  KEY idx_user_profiles_area (area_name),
  CONSTRAINT fk_user_profiles_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. User Warnings Table
CREATE TABLE IF NOT EXISTS user_warnings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  admin_id BIGINT UNSIGNED NOT NULL,
  reason TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_user_warnings_user (user_id),
  KEY idx_user_warnings_admin (admin_id),
  CONSTRAINT fk_user_warnings_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
