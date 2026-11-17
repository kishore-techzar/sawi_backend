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

-- 4. Seed Initial Main Categories (Parent Categories)
INSERT INTO categories (id, parent_id, name_en, name_ar, slug, image_url, status, display_order)
VALUES
(1, NULL, 'Electronics', 'إلكترونيات', 'electronics', '/Assets/Categories/electronics.jpg', 'active', 1),
(2, NULL, 'Cars', 'سيارات', 'cars', '/Assets/Categories/cars.jpg', 'active', 2),
(3, NULL, 'Real Estate', 'عقارات', 'real-estate', '/Assets/Categories/real_estate.jpg', 'active', 3),
(4, NULL, 'Home & Living', 'أثاث وديكور', 'home-living', '/Assets/Categories/home_living.jpg', 'active', 4),
(5, NULL, 'Fashion', 'موضة وأزياء', 'fashion', '/Assets/Categories/fashion.jpg', 'active', 5),
(6, NULL, 'Gaming', 'ألعاب الفيديو', 'gaming', '/Assets/Categories/gaming.jpg', 'active', 6)
ON DUPLICATE KEY UPDATE 
name_en = VALUES(name_en),
name_ar = VALUES(name_ar);

-- 5. Seed Subcategories under Electronics (parent_id = 1)
INSERT INTO categories (id, parent_id, name_en, name_ar, slug, status, display_order)
VALUES
(101, 1, 'Phones & Tablets', 'هواتف وأجهزة لوحية', 'phones-tablets', 'active', 1),
(102, 1, 'Laptops & Computers', 'أجهزة كمبيوتر ومحمولة', 'laptops-computers',  'active', 2),
(103, 1, 'Television & Audio', 'تلفزيونات وأجهزة صوتية', 'television-audio', 'active', 3),
(104, 1, 'Cameras', 'كاميرات وتصوير', 'cameras', 'active', 4)
ON DUPLICATE KEY UPDATE 
name_en = VALUES(name_en),
name_ar = VALUES(name_ar);

-- 6. Seed Subcategories under Cars (parent_id = 2)
INSERT INTO categories (id, parent_id, name_en, name_ar, slug,status, display_order)
VALUES
(201, 2, 'Used Cars', 'سيارات مستعملة', 'used-cars', 'active', 1),
(202, 2, 'New Cars', 'سيارات جديدة', 'new-cars', 'active', 2),
(203, 2, 'Auto Parts & Accessories', 'قطع غيار وإكسسوارات', 'auto-parts-accessories', 'active', 3),
(204, 2, 'Motorcycles', 'دراجات نارية', 'motorcycles', 'active', 4),
(205, 2, 'Heavy Vehicles', 'مركبات ثقيلة', 'heavy-vehicles', 'active', 5),
(206, 2, 'Boats & Watercraft', 'قوارب ويخوت', 'boats-watercraft', 'active', 6)
ON DUPLICATE KEY UPDATE 
name_en = VALUES(name_en),
name_ar = VALUES(name_ar);

-- 7. Seed Subcategories under Real Estate (parent_id = 3)
INSERT INTO categories (id, parent_id, name_en, name_ar, slug, status, display_order)
VALUES
(301, 3, 'Apartments for Rent', 'شقق للإيجار', 'apartments-rent', 'active', 1),
(302, 3, 'Villas for Rent', 'فلل للإيجار', 'villas-rent', 'active', 2),
(303, 3, 'Properties for Sale', 'عقارات للبيع', 'properties-sale', 'active', 3),
(304, 3, 'Commercial Properties', 'عقارات تجارية', 'commercial-properties', 'active', 4),
(305, 3, 'Rooms for Rent', 'غرف مشتركة للإيجار', 'rooms-rent', 'active', 5)
ON DUPLICATE KEY UPDATE 
name_en = VALUES(name_en),
name_ar = VALUES(name_ar);

-- 8. Seed Subcategories under Home & Living (parent_id = 4)
INSERT INTO categories (id, parent_id, name_en, name_ar, slug, status, display_order)
VALUES
(401, 4, 'Furniture', 'أثاث', 'furniture', 'active', 1),
(402, 4, 'Home Appliances', 'أجهزة منزلية', 'home-appliances', 'active', 2),
(403, 4, 'Home Decor', 'ديكور منزلي', 'home-decor', 'active', 3),
(404, 4, 'Garden & Outdoor', 'حديقة وخارجية', 'garden-outdoor', 'active', 4),
(405, 4, 'Kitchenware', 'أدوات المطبخ', 'kitchenware', 'active', 5),
(406, 4, 'Lighting', 'إضاءة', 'lighting', 'active', 6),
(407, 4, 'Bedding & Bath', 'مفروشات وحمام', 'bedding-bath', 'active', 7),
(408, 4, 'Tools & DIY', 'أدوات وتحسينات منزلية', 'tools-diy', 'active', 8)
ON DUPLICATE KEY UPDATE 
name_en = VALUES(name_en),
name_ar = VALUES(name_ar);

-- 9. Seed Subcategories under Fashion (parent_id = 5)
INSERT INTO categories (id, parent_id, name_en, name_ar, slug, status, display_order)
VALUES
(501, 5, 'Men\'s Clothing', 'ملابس رجالية', 'mens-clothing', 'active', 1),
(502, 5, 'Women\'s Clothing', 'ملابس نسائية', 'womens-clothing', 'active', 2),
(503, 5, 'Watches & Jewelry', 'ساعات ومجوهرات', 'watches-jewelry', 'active', 3),
(504, 5, 'Bags & Shoes', 'حقائب وأحذية', 'bags-shoes', 'active', 4)
ON DUPLICATE KEY UPDATE 
name_en = VALUES(name_en),
name_ar = VALUES(name_ar);

-- 10. Seed Subcategories under Gaming (parent_id = 6)
INSERT INTO categories (id, parent_id, name_en, name_ar, slug, status, display_order)
VALUES
(601, 6, 'Consoles', 'منصات ألعاب', 'consoles', 'active', 1),
(602, 6, 'Video Games', 'ألعاب فيديو', 'video-games', 'active', 2),
(603, 6, 'Gaming PC & Accessories', 'أجهزة ملحقات ألعاب', 'gaming-pc-accessories', 'active', 3)
ON DUPLICATE KEY UPDATE 
name_en = VALUES(name_en),
name_ar = VALUES(name_ar);
