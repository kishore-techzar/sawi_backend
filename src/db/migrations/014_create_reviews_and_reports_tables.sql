-- =============================================================================
-- Migration: 014_create_reviews_and_reports_tables.sql
-- Description:
--   1. Create user_reviews table (ratings & reviews between buyers and sellers)
--   2. Create reported_content table (reports against users and listings)
-- =============================================================================

-- User Reviews Table (Buyer rates Seller)
CREATE TABLE IF NOT EXISTS user_reviews (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  reviewer_id BIGINT UNSIGNED NOT NULL, -- Who gave the review (Buyer)
  seller_id BIGINT UNSIGNED NOT NULL,   -- Who received the review (Seller)
  listing_id BIGINT UNSIGNED NULL,      -- Optional: Associated listing
  rating DECIMAL(2, 1) NOT NULL,        -- Rating e.g. 5.0, 4.8, 1.0 (between 1 and 5)
  review_text TEXT NULL,                -- Optional written review
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_rev_seller (seller_id),
  KEY idx_rev_reviewer (reviewer_id),
  CONSTRAINT fk_rev_seller FOREIGN KEY (seller_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_rev_reviewer FOREIGN KEY (reviewer_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Reported Content Table (Reports against users or listings)
CREATE TABLE IF NOT EXISTS reported_content (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  reporter_id BIGINT UNSIGNED NOT NULL,
  reported_user_id BIGINT UNSIGNED NULL,
  listing_id BIGINT UNSIGNED NULL,
  reason VARCHAR(255) NOT NULL,
  details TEXT NULL,
  status ENUM('pending', 'reviewed', 'resolved', 'dismissed') NOT NULL DEFAULT 'pending',
  resolved_by BIGINT UNSIGNED NULL,
  resolved_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_rep_user (reported_user_id),
  KEY idx_rep_status (status),
  CONSTRAINT fk_rep_reporter FOREIGN KEY (reporter_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_rep_user FOREIGN KEY (reported_user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
