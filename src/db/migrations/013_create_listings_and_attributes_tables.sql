-- =============================================================================
-- Migration: 013_create_listings_and_attributes_tables.sql
-- Description:
--   1. Create category_attributes and category_attribute_options (scalable dynamic form)
--   2. Create listings table
--   3. Create listing_images table
--   4. Create listing_attribute_values table
--   5. Seed common category attributes for Electronics, Cars, Real Estate, Fashion, etc.
-- =============================================================================

-- Category Attributes (Defines fields required/optional per category/subcategory)
CREATE TABLE IF NOT EXISTS category_attributes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  category_id INT NOT NULL,
  field_name VARCHAR(100) NOT NULL,
  label_en VARCHAR(150) NOT NULL,
  label_ar VARCHAR(150) NOT NULL,
  field_type ENUM('text', 'number', 'select', 'multiselect', 'radio', 'boolean') NOT NULL DEFAULT 'text',
  is_required BOOLEAN NOT NULL DEFAULT FALSE,
  display_order INT NOT NULL DEFAULT 0,
  placeholder_en VARCHAR(200) NULL,
  placeholder_ar VARCHAR(200) NULL,
  unit VARCHAR(50) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_cat_attr_category (category_id),
  CONSTRAINT fk_cat_attr_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Category Attribute Options (For select/radio/multiselect fields)
CREATE TABLE IF NOT EXISTS category_attribute_options (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  attribute_id BIGINT UNSIGNED NOT NULL,
  value_en VARCHAR(150) NOT NULL,
  value_ar VARCHAR(150) NOT NULL,
  display_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_cat_attr_opt_attr (attribute_id),
  CONSTRAINT fk_cat_attr_opt_attr FOREIGN KEY (attribute_id) REFERENCES category_attributes (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Listings Table
CREATE TABLE IF NOT EXISTS listings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  category_id INT NOT NULL,
  subcategory_id INT NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  price DECIMAL(12, 2) NOT NULL,
  currency VARCHAR(3) NOT NULL DEFAULT 'AED',
  item_condition ENUM('new', 'used', 'like_new', 'used_good', 'used_fair', 'not_applicable') NOT NULL DEFAULT 'used',
  status ENUM('active', 'sold') NOT NULL DEFAULT 'active',
  
  -- Location information
  country VARCHAR(100) NOT NULL DEFAULT 'United Arab Emirates',
  emirate ENUM('Abu Dhabi', 'Dubai', 'Sharjah', 'Ajman', 'Umm Al Quwain', 'Ras Al Khaimah', 'Fujairah') NULL,
  city VARCHAR(100) NULL,
  area_name VARCHAR(150) NULL,
  address VARCHAR(255) NULL,
  lat DECIMAL(10, 8) NULL,
  lng DECIMAL(11, 8) NULL,

  -- Metadata
  views_count INT UNSIGNED NOT NULL DEFAULT 0,
  favorites_count INT UNSIGNED NOT NULL DEFAULT 0,
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  KEY idx_listings_user (user_id),
  KEY idx_listings_category (category_id),
  KEY idx_listings_subcategory (subcategory_id),
  KEY idx_listings_status (status),
  KEY idx_listings_coords (lat, lng),
  KEY idx_listings_emirate (emirate),
  KEY idx_listings_created (created_at),
  CONSTRAINT fk_listings_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_listings_category FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE RESTRICT,
  CONSTRAINT fk_listings_subcategory FOREIGN KEY (subcategory_id) REFERENCES categories (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Listing Images Table
CREATE TABLE IF NOT EXISTS listing_images (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  listing_id BIGINT UNSIGNED NOT NULL,
  image_url VARCHAR(500) NOT NULL,
  display_order INT NOT NULL DEFAULT 0,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_listing_images_listing (listing_id),
  KEY idx_listing_images_primary (listing_id, is_primary),
  CONSTRAINT fk_listing_images_listing FOREIGN KEY (listing_id) REFERENCES listings (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Listing Dynamic Attribute Values Table
CREATE TABLE IF NOT EXISTS listing_attribute_values (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  listing_id BIGINT UNSIGNED NOT NULL,
  attribute_id BIGINT UNSIGNED NOT NULL,
  field_name VARCHAR(100) NOT NULL,
  attribute_value TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_list_attr_val_listing (listing_id),
  KEY idx_list_attr_val_attr (attribute_id),
  CONSTRAINT fk_list_attr_val_listing FOREIGN KEY (listing_id) REFERENCES listings (id) ON DELETE CASCADE,
  CONSTRAINT fk_list_attr_val_attr FOREIGN KEY (attribute_id) REFERENCES category_attributes (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed Common Dynamic Category Attributes
-- Electronics (parent_id = 1)
INSERT INTO category_attributes (id, category_id, field_name, label_en, label_ar, field_type, is_required, display_order, placeholder_en, placeholder_ar)
VALUES
(1, 1, 'brand', 'Brand', 'العلامة التجارية', 'text', TRUE, 1, 'e.g. Apple, Samsung, Sony', 'مثال: أبل، سامسونج، سوني'),
(2, 1, 'model', 'Model', 'الموديل', 'text', FALSE, 2, 'e.g. iPhone 15 Pro, Galaxy S24', 'مثال: آيفون 15 برو'),
(3, 1, 'storage', 'Storage Capacity', 'سعة التخزين', 'select', FALSE, 3, 'Select storage', 'اختر سعة التخزين')
ON DUPLICATE KEY UPDATE label_en = VALUES(label_en);

INSERT INTO category_attribute_options (attribute_id, value_en, value_ar, display_order)
VALUES
(3, '64 GB', '64 جيجابايت', 1),
(3, '128 GB', '128 جيجابايت', 2),
(3, '256 GB', '256 جيجابايت', 3),
(3, '512 GB', '512 جيجابايت', 4),
(3, '1 TB', '1 تيرابايت', 5)
ON DUPLICATE KEY UPDATE value_en = VALUES(value_en);

-- Cars (parent_id = 2)
INSERT INTO category_attributes (id, category_id, field_name, label_en, label_ar, field_type, is_required, display_order, placeholder_en, placeholder_ar)
VALUES
(4, 2, 'make', 'Make', 'الشركة المصنعة', 'text', TRUE, 1, 'Toyota', 'تويوتا'),
(5, 2, 'model', 'Model', 'الموديل', 'text', TRUE, 2, 'Corolla', 'كورولا'),
(6, 2, 'year', 'Year', 'سنة الصنع', 'number', TRUE, 3, '2020', '2020'),
(7, 2, 'mileage', 'Mileage (km)', 'المسافة المقطوعة (كم)', 'number', TRUE, 4, '2020', '2020')
ON DUPLICATE KEY UPDATE 
  field_name = VALUES(field_name),
  label_en = VALUES(label_en),
  label_ar = VALUES(label_ar),
  field_type = VALUES(field_type),
  is_required = VALUES(is_required),
  display_order = VALUES(display_order),
  placeholder_en = VALUES(placeholder_en),
  placeholder_ar = VALUES(placeholder_ar);

-- Real Estate (parent_id = 3)
INSERT INTO category_attributes (id, category_id, field_name, label_en, label_ar, field_type, is_required, display_order, placeholder_en, placeholder_ar)
VALUES
(10, 3, 'property_type', 'Property Type', 'نوع العقار', 'select', TRUE, 1, 'Select property type', 'اختر نوع العقار'),
(11, 3, 'bedrooms', 'Bedrooms', 'عدد غرف النوم', 'select', TRUE, 2, 'Select bedrooms', 'اختر عدد الغرف'),
(12, 3, 'bathrooms', 'Bathrooms', 'عدد دورات المياه', 'select', TRUE, 3, 'Select bathrooms', 'اختر عدد الحمامات'),
(13, 3, 'area_sqft', 'Area (Sq.ft)', 'المساحة (قدم مربع)', 'number', TRUE, 4, 'e.g. 1200', 'مثال: 1200'),
(14, 3, 'furnishing', 'Furnishing Status', 'حالة التأثيث', 'select', FALSE, 5, 'Select furnishing', 'اختر التأثيث')
ON DUPLICATE KEY UPDATE label_en = VALUES(label_en);

INSERT INTO category_attribute_options (attribute_id, value_en, value_ar, display_order)
VALUES
(10, 'Apartment', 'شقة', 1),
(10, 'Villa', 'فيلا', 2),
(10, 'Townhouse', 'تاون هاوس', 3),
(10, 'Penthouse', 'بنتهاوس', 4),
(10, 'Office / Commercial', 'مكتب / تجاري', 5),
(11, 'Studio', 'استوديو', 1),
(11, '1 Bedroom', 'غرفة واحدة', 2),
(11, '2 Bedrooms', 'غرفتان', 3),
(11, '3 Bedrooms', '3 غرف', 4),
(11, '4+ Bedrooms', '4 غرف أو أكثر', 5),
(12, '1', '1', 1),
(12, '2', '2', 2),
(12, '3', '3', 3),
(12, '4+', '4 أو أكثر', 4),
(14, 'Furnished', 'مفروش', 1),
(14, 'Unfurnished', 'غير مفروش', 2),
(14, 'Semi-Furnished', 'نصف مفروش', 3)
ON DUPLICATE KEY UPDATE value_en = VALUES(value_en);
