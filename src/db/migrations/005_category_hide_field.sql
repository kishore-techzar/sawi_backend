-- =============================================================================
-- Migration: 005_category_hide_field.sql
-- Description: Add is_hidden column and index to categories table for Hide Category feature
-- =============================================================================

ALTER TABLE categories
ADD COLUMN is_hidden TINYINT(1) NOT NULL DEFAULT 0 AFTER status,
ADD INDEX idx_categories_is_hidden (is_hidden);

-- Sync initial values with existing status column
UPDATE categories SET is_hidden = 1 WHERE status = 'inactive';
UPDATE categories SET is_hidden = 0 WHERE status = 'active';
