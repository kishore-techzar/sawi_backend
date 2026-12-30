-- =============================================================================
-- Migration: 021_messaging_clear_message_ids.sql
-- Description:
--   Store the last visible message id at the moment a user clears/deletes a
--   chat, per side. Message visibility after a delete is decided by
--   `message.id > *_cleared_message_id`. This is exact (no same-second
--   timestamp race between "delete" and "new message arrives").
-- =============================================================================

ALTER TABLE conversations
  ADD COLUMN buyer_cleared_message_id BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER buyer_cleared_at,
  ADD COLUMN seller_cleared_message_id BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER seller_cleared_at;
