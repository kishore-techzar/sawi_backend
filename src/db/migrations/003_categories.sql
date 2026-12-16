-- =============================================================================
-- Migration: 003_categories.sql
-- Description: Create Categories Table with Bilingual (EN/AR) & Subcategories Support
-- =============================================================================

-- 1. Create Categories Table
CREATE TABLE IF NOT EXISTS categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  parent_id INT NULL,
  name_en VARCHAR(100) NOT NULL,
  name_ar VARCHAR(100) NOT NULL,
  slug VARCHAR(120) NOT NULL UNIQUE,
  image_url VARCHAR(500) NULL,
  status ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  display_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_categories_parent (parent_id),
  INDEX idx_categories_slug (slug),
  INDEX idx_categories_status (status),
  INDEX idx_categories_display_order (display_order),
  CONSTRAINT fk_categories_parent FOREIGN KEY (parent_id) REFERENCES categories (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Add Category Permissions to permissions table if not exist
INSERT IGNORE INTO permissions (name, slug, module, description) VALUES
('View Categories', 'category.view', 'categories', 'View category and subcategory listings'),
('Create Categories', 'category.create', 'categories', 'Create new categories and subcategories'),
('Update Categories', 'category.update', 'categories', 'Update existing categories and subcategories'),
('Delete Categories', 'category.delete', 'categories', 'Delete categories and subcategories');

-- 3. Assign category permissions to Super Admin role
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.slug IN ('category.view', 'category.create', 'category.update', 'category.delete')
WHERE r.slug = 'super_admin';

