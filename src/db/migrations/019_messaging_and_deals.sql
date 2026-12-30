-- =============================================================================
-- Migration: 019_messaging_and_deals.sql
-- Description:
--   1. Add user presence column (last_active_at)
--   2. Create conversations, messages and user_blocks tables
--   3. Create deals table for "marked as sold" / buyer confirmation flow
--   4. Link user_reviews to a deal/conversation (verified deal review)
-- =============================================================================

-- 1. Presence
ALTER TABLE users
  ADD COLUMN last_active_at DATETIME NULL AFTER last_login_at;

-- 2. Conversations (one per listing + buyer + seller)
CREATE TABLE IF NOT EXISTS conversations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  listing_id BIGINT UNSIGNED NOT NULL,
  buyer_id BIGINT UNSIGNED NOT NULL,
  seller_id BIGINT UNSIGNED NOT NULL,

  buyer_last_read_message_id BIGINT UNSIGNED NULL,
  seller_last_read_message_id BIGINT UNSIGNED NULL,
  buyer_last_read_at DATETIME NULL,
  seller_last_read_at DATETIME NULL,
  buyer_deleted_at DATETIME NULL,
  seller_deleted_at DATETIME NULL,

  last_message_id BIGINT UNSIGNED NULL,
  last_message_at DATETIME NULL,

  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  UNIQUE KEY uq_conv_listing_buyer_seller (listing_id, buyer_id, seller_id),
  KEY idx_conv_buyer (buyer_id, buyer_deleted_at, last_message_at),
  KEY idx_conv_seller (seller_id, seller_deleted_at, last_message_at),
  KEY idx_conv_last_message (last_message_at),
  CONSTRAINT fk_conv_listing FOREIGN KEY (listing_id) REFERENCES listings (id) ON DELETE CASCADE,
  CONSTRAINT fk_conv_buyer FOREIGN KEY (buyer_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_conv_seller FOREIGN KEY (seller_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Messages
CREATE TABLE IF NOT EXISTS messages (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  conversation_id BIGINT UNSIGNED NOT NULL,
  sender_id BIGINT UNSIGNED NULL,
  type ENUM('text', 'image', 'system') NOT NULL DEFAULT 'text',
  body TEXT NULL,
  image_url VARCHAR(500) NULL,
  metadata JSON NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),

  PRIMARY KEY (id),
  KEY idx_messages_conversation (conversation_id, id),
  KEY idx_messages_sender (sender_id),
  CONSTRAINT fk_messages_conversation FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE,
  CONSTRAINT fk_messages_sender FOREIGN KEY (sender_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. User blocks
CREATE TABLE IF NOT EXISTS user_blocks (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  blocker_id BIGINT UNSIGNED NOT NULL,
  blocked_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  UNIQUE KEY uq_user_blocks_pair (blocker_id, blocked_id),
  KEY idx_user_blocks_blocked (blocked_id),
  CONSTRAINT fk_user_blocks_blocker FOREIGN KEY (blocker_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_user_blocks_blocked FOREIGN KEY (blocked_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Deals (seller marks item sold to the buyer in a conversation)
CREATE TABLE IF NOT EXISTS deals (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  conversation_id BIGINT UNSIGNED NOT NULL,
  listing_id BIGINT UNSIGNED NOT NULL,
  buyer_id BIGINT UNSIGNED NOT NULL,
  seller_id BIGINT UNSIGNED NOT NULL,
  status ENUM('marked_sold', 'completed', 'declined') NOT NULL DEFAULT 'marked_sold',
  final_price DECIMAL(12, 2) NULL,
  currency VARCHAR(3) NOT NULL DEFAULT 'AED',
  marked_sold_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  buyer_confirmed_at DATETIME NULL,
  declined_at DATETIME NULL,
  decline_reason VARCHAR(500) NULL,
  review_dismissed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  UNIQUE KEY uq_deals_conversation (conversation_id),
  KEY idx_deals_listing_status (listing_id, status),
  KEY idx_deals_buyer_status (buyer_id, status),
  KEY idx_deals_seller (seller_id),
  CONSTRAINT fk_deals_conversation FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE,
  CONSTRAINT fk_deals_listing FOREIGN KEY (listing_id) REFERENCES listings (id) ON DELETE CASCADE,
  CONSTRAINT fk_deals_buyer FOREIGN KEY (buyer_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_deals_seller FOREIGN KEY (seller_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Link existing user_reviews table to deals
ALTER TABLE user_reviews
  ADD COLUMN deal_id BIGINT UNSIGNED NULL AFTER listing_id;

ALTER TABLE user_reviews
  ADD COLUMN conversation_id BIGINT UNSIGNED NULL AFTER deal_id;

ALTER TABLE user_reviews
  ADD UNIQUE KEY uq_user_reviews_deal (deal_id);

ALTER TABLE user_reviews
  ADD CONSTRAINT fk_user_reviews_deal FOREIGN KEY (deal_id) REFERENCES deals (id) ON DELETE SET NULL;

ALTER TABLE user_reviews
  ADD CONSTRAINT fk_user_reviews_conversation FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE SET NULL;
