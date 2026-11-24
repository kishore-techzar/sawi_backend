-- =============================================================================
-- Migration: 013_user_profile_completion_fields.sql
-- Description:
--   1. Add profile_completed_at to users table
--   2. Add display_name, date_of_birth, avatar_url to user_profiles table
-- =============================================================================
-- 1. Add profile_completed_at to users table
ALTER TABLE users 
ADD COLUMN profile_completed_at DATETIME NULL AFTER status;

-- 2. Add profile identity fields to user_profiles table
ALTER TABLE user_profiles
ADD COLUMN display_name VARCHAR(100)NOT NULL AFTER user_id,
ADD COLUMN date_of_birth DATE NOT NULL AFTER display_name,
ADD COLUMN avatar_url VARCHAR(500) NULL AFTER date_of_birth; 