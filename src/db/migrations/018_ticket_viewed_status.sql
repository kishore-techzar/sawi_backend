-- =============================================================================
-- Migration: 018_ticket_viewed_status.sql
-- Description:
--   1. Replace the "in_progress" ticket status with "viewed" (set automatically
--      when an admin opens the ticket).
--   2. Existing in_progress tickets become viewed.
-- =============================================================================

ALTER TABLE support_tickets
  MODIFY COLUMN status ENUM('open', 'viewed', 'resolved', 'closed') NOT NULL DEFAULT 'open';

UPDATE support_tickets SET status = 'viewed' WHERE status = 'in_progress';

UPDATE support_ticket_history SET from_status = 'viewed' WHERE from_status = 'in_progress';

UPDATE support_ticket_history SET to_status = 'viewed' WHERE to_status = 'in_progress';
