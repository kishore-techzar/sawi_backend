-- =============================================================================
-- Migration: 017_support_tickets.sql
-- Description:
--   1. Create support_tickets and support_ticket_history tables
--   2. Backfill existing appeal rows from user_reinstate_requests
--   3. Seed Support Tickets / Reinstate Users permissions and role mappings
-- =============================================================================

CREATE TABLE IF NOT EXISTS support_tickets (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  ticket_reference VARCHAR(40) NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  subject VARCHAR(255) NOT NULL DEFAULT 'Account reinstatement appeal',
  query_description TEXT NOT NULL,
  status ENUM('open', 'in_progress', 'resolved', 'closed') NOT NULL DEFAULT 'open',
  decision ENUM('reinstated', 'kept_suspended') NULL,
  resolution_note TEXT NULL,
  closed_by INT NULL,
  resolved_at DATETIME NULL,
  closed_at DATETIME NULL,
  legacy_request_id BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_support_tickets_reference (ticket_reference),
  UNIQUE KEY uq_support_tickets_legacy_request (legacy_request_id),
  KEY idx_support_tickets_user (user_id),
  KEY idx_support_tickets_status (status),
  KEY idx_support_tickets_created_at (created_at),
  KEY idx_support_tickets_closed_by (closed_by),
  CONSTRAINT fk_support_tickets_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_support_tickets_closed_by
    FOREIGN KEY (closed_by) REFERENCES admins (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS support_ticket_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  ticket_id BIGINT UNSIGNED NOT NULL,
  admin_id INT NULL,
  action VARCHAR(50) NOT NULL,
  from_status VARCHAR(20) NULL,
  to_status VARCHAR(20) NULL,
  note TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_support_ticket_history_ticket (ticket_id, created_at),
  KEY idx_support_ticket_history_admin (admin_id),
  CONSTRAINT fk_support_ticket_history_ticket
    FOREIGN KEY (ticket_id) REFERENCES support_tickets (id) ON DELETE CASCADE,
  CONSTRAINT fk_support_ticket_history_admin
    FOREIGN KEY (admin_id) REFERENCES admins (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Backfill any reinstatement appeals already raised from the mobile app
INSERT IGNORE INTO support_tickets (
  ticket_reference,
  user_id,
  subject,
  query_description,
  status,
  decision,
  resolution_note,
  resolved_at,
  closed_at,
  legacy_request_id,
  created_at,
  updated_at
)
SELECT
  CONCAT('TKT-', YEAR(rr.created_at), '-', LPAD(rr.id, 6, '0')),
  rr.user_id,
  'Account reinstatement appeal',
  rr.message,
  CASE WHEN rr.status = 'pending' THEN 'open' ELSE 'closed' END,
  CASE
    WHEN rr.status = 'approved' THEN 'reinstated'
    WHEN rr.status = 'rejected' THEN 'kept_suspended'
    ELSE NULL
  END,
  rr.admin_note,
  CASE WHEN rr.status <> 'pending' THEN COALESCE(rr.reviewed_at, rr.updated_at) ELSE NULL END,
  CASE WHEN rr.status <> 'pending' THEN COALESCE(rr.reviewed_at, rr.updated_at) ELSE NULL END,
  rr.id,
  rr.created_at,
  rr.updated_at
FROM user_reinstate_requests rr
LEFT JOIN support_tickets existing ON existing.legacy_request_id = rr.id
WHERE existing.id IS NULL;

-- History entry for every backfilled / newly created ticket
INSERT IGNORE INTO support_ticket_history (
  ticket_id,
  admin_id,
  action,
  to_status,
  note,
  created_at
)
SELECT
  st.id,
  NULL,
  'created',
  'open',
  'Support ticket raised by suspended user.',
  st.created_at
FROM support_tickets st
LEFT JOIN support_ticket_history h
  ON h.ticket_id = st.id AND h.action = 'created'
WHERE h.id IS NULL;

-- History entry for already reviewed legacy requests
INSERT IGNORE INTO support_ticket_history (
  ticket_id,
  admin_id,
  action,
  from_status,
  to_status,
  note,
  created_at
)
SELECT
  st.id,
  rr.admin_id,
  CASE WHEN rr.status = 'approved' THEN 'reinstated' ELSE 'kept_suspended' END,
  'open',
  'closed',
  COALESCE(rr.admin_note, CASE WHEN rr.status = 'approved' THEN 'Account reinstated by admin.' ELSE 'Appeal reviewed - account kept suspended.' END),
  COALESCE(rr.reviewed_at, rr.updated_at)
FROM support_tickets st
INNER JOIN user_reinstate_requests rr ON rr.id = st.legacy_request_id
LEFT JOIN support_ticket_history h
  ON h.ticket_id = st.id AND h.action IN ('reinstated', 'kept_suspended')
WHERE rr.status <> 'pending' AND h.id IS NULL;

-- Permissions for the Support Tickets module
INSERT IGNORE INTO permissions (name, slug, module, description) VALUES
  ('View Support Tickets', 'support_ticket.view', 'support_tickets', 'View support tickets raised by suspended users'),
  ('Manage Support Tickets', 'support_ticket.manage', 'support_tickets', 'Update ticket status, add handling notes, record resolutions and close tickets'),
  ('Reinstate Users', 'user.reinstate', 'users', 'Reinstate suspended marketplace user accounts');

-- Super Admin always receives every permission (including permissions added later)
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
INNER JOIN permissions p ON p.slug IN ('support_ticket.view', 'support_ticket.manage', 'user.reinstate')
WHERE r.slug = 'super_admin';

-- Standard Admin can view and manage support tickets but cannot reinstate accounts
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
INNER JOIN permissions p ON p.slug IN ('support_ticket.view', 'support_ticket.manage')
WHERE r.slug = 'admin';

-- Operations Manager handles moderation and dispute/appeal resolution
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
INNER JOIN permissions p ON p.slug IN ('support_ticket.view', 'support_ticket.manage', 'user.reinstate')
WHERE r.slug = 'operations_manager';
