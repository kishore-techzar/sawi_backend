-- =============================================================================
-- Migration: 020_messaging_hardening.sql
-- Description:
--   Add per-side "cleared at" timestamps to conversations.
--   Deleting a chat hides it from that user's list AND clears their visible
--   history (messages created before the clear time stay hidden). A new message
--   restores the chat but only shows messages after the clear time.
-- =============================================================================

ALTER TABLE conversations
  ADD COLUMN buyer_cleared_at DATETIME(3) NULL AFTER buyer_deleted_at,
  ADD COLUMN seller_cleared_at DATETIME(3) NULL AFTER seller_deleted_at;
