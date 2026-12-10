-- =============================================================================
-- Seed: Cars + Electronics dynamic form fields (category_attributes)
-- Database: sawi_db
-- -----------------------------------------------------------------------------
-- Fields live on SUBCATEGORIES (leaf categories), matching the post flow:
--   Cars → Used Cars / New Cars
--   Electronics → Phones & Tablets / Laptops & Computers / Television & Audio /
--                 Cameras
--
-- Matches the Figma "Step 4 - Item Details" spec:
--   Cars: Make*, Model*, Year*, Mileage (km)*
--   Electronics: Brand* + type-specific fields
--
-- Standard fields (Title, Condition, Price, Location, Description) are global
-- listing columns handled by the app — they are NOT category_attributes.
--
-- Safe to re-run: fixed IDs + ON DUPLICATE KEY UPDATE.
-- =============================================================================

SET NAMES utf8mb4;

-- -----------------------------------------------------------------------------
-- 1) Cleanup: remove all previous seed rows (and their options via FK cascade)
-- -----------------------------------------------------------------------------
DELETE FROM category_attributes
WHERE category_id IN (1, 2, 3)
   OR category_id BETWEEN 101 AND 104
   OR category_id BETWEEN 201 AND 206;

-- =============================================================================
-- CARS → Used Cars (id 201)  — exactly like the Figma Step 4
-- =============================================================================
INSERT INTO category_attributes
  (id, category_id, field_name, label_en, label_ar, field_type, is_required, display_order, placeholder_en, placeholder_ar, unit)
VALUES
  (2001, 201, 'make',    'Make',        'الشركة المصنعة',         'text',   TRUE, 1, 'Toyota',  'تويوتا', ''),
  (2002, 201, 'model',   'Model',       'الموديل',               'text',   TRUE, 2, 'Corolla', 'كورولا', ''),
  (2003, 201, 'year',    'Year',        'سنة الصنع',             'number', TRUE, 3, '2020',    '2020',   ''),
  (2004, 201, 'mileage', 'Mileage (km)','المسافة المقطوعة (كم)', 'number', TRUE, 4, '2020',    '2020',   'km')
ON DUPLICATE KEY UPDATE
  category_id    = VALUES(category_id),
  field_name     = VALUES(field_name),
  label_en       = VALUES(label_en),
  label_ar       = VALUES(label_ar),
  field_type     = VALUES(field_type),
  is_required    = VALUES(is_required),
  display_order  = VALUES(display_order),
  placeholder_en = VALUES(placeholder_en),
  placeholder_ar = VALUES(placeholder_ar),
  unit           = VALUES(unit);

-- =============================================================================
-- CARS → New Cars (id 202)
-- (Mileage optional for brand-new vehicles)
-- =============================================================================
INSERT INTO category_attributes
  (id, category_id, field_name, label_en, label_ar, field_type, is_required, display_order, placeholder_en, placeholder_ar, unit)
VALUES
  (2101, 202, 'make',    'Make',        'الشركة المصنعة',         'text',   TRUE,  1, 'Toyota',  'تويوتا', ''),
  (2102, 202, 'model',   'Model',       'الموديل',               'text',   TRUE,  2, 'Corolla', 'كورولا', ''),
  (2103, 202, 'year',    'Year',        'سنة الصنع',             'number', TRUE,  3, '2026',    '2026',   ''),
  (2104, 202, 'mileage', 'Mileage (km)','المسافة المقطوعة (كم)', 'number', FALSE, 4, '0',       '0',      'km')
ON DUPLICATE KEY UPDATE
  category_id    = VALUES(category_id),
  field_name     = VALUES(field_name),
  label_en       = VALUES(label_en),
  label_ar       = VALUES(label_ar),
  field_type     = VALUES(field_type),
  is_required    = VALUES(is_required),
  display_order  = VALUES(display_order),
  placeholder_en = VALUES(placeholder_en),
  placeholder_ar = VALUES(placeholder_ar),
  unit           = VALUES(unit);

-- =============================================================================
-- ELECTRONICS → Phones & Tablets (id 101)
-- =============================================================================
INSERT INTO category_attributes
  (id, category_id, field_name, label_en, label_ar, field_type, is_required, display_order, placeholder_en, placeholder_ar, unit)
VALUES
  (1001, 101, 'brand',   'Brand',            'العلامة التجارية', 'text',   TRUE,  1, 'e.g. Apple, Samsung', 'مثال: آبل، سامسونج', ''),
  (1002, 101, 'model',   'Model',            'الموديل',           'text',   FALSE, 2, 'e.g. iPhone 15 Pro',  'مثال: آيفون 15 برو', ''),
  (1003, 101, 'storage', 'Storage Capacity', 'سعة التخزين',       'select', FALSE, 3, 'Select storage',      'اختر سعة التخزين',   '')
ON DUPLICATE KEY UPDATE
  category_id    = VALUES(category_id),
  field_name     = VALUES(field_name),
  label_en       = VALUES(label_en),
  label_ar       = VALUES(label_ar),
  field_type     = VALUES(field_type),
  is_required    = VALUES(is_required),
  display_order  = VALUES(display_order),
  placeholder_en = VALUES(placeholder_en),
  placeholder_ar = VALUES(placeholder_ar),
  unit           = VALUES(unit);

INSERT INTO category_attribute_options (id, attribute_id, value_en, value_ar, display_order) VALUES
  (11001, 1003, '64 GB',  '64 جيجابايت',  1),
  (11002, 1003, '128 GB', '128 جيجابايت', 2),
  (11003, 1003, '256 GB', '256 جيجابايت', 3),
  (11004, 1003, '512 GB', '512 جيجابايت', 4),
  (11005, 1003, '1 TB',   '1 تيرابايت',   5)
ON DUPLICATE KEY UPDATE value_en = VALUES(value_en), value_ar = VALUES(value_ar), display_order = VALUES(display_order);

-- =============================================================================
-- ELECTRONICS → Laptops & Computers (id 102)
-- =============================================================================
INSERT INTO category_attributes
  (id, category_id, field_name, label_en, label_ar, field_type, is_required, display_order, placeholder_en, placeholder_ar, unit)
VALUES
  (1101, 102, 'brand',   'Brand',            'العلامة التجارية', 'text',   TRUE,  1, 'e.g. Dell, HP, Apple', 'مثال: ديل، إتش بي، آبل', ''),
  (1102, 102, 'model',   'Model',            'الموديل',           'text',   FALSE, 2, 'e.g. MacBook Air M3',  'مثال: ماك بوك إير',       ''),
  (1103, 102, 'ram',     'RAM',              'الذاكرة العشوائية', 'select', FALSE, 3, 'Select RAM',           'اختر الذاكرة',            ''),
  (1104, 102, 'storage', 'Storage Capacity', 'سعة التخزين',       'select', FALSE, 4, 'Select storage',       'اختر سعة التخزين',        '')
ON DUPLICATE KEY UPDATE
  category_id    = VALUES(category_id),
  field_name     = VALUES(field_name),
  label_en       = VALUES(label_en),
  label_ar       = VALUES(label_ar),
  field_type     = VALUES(field_type),
  is_required    = VALUES(is_required),
  display_order  = VALUES(display_order),
  placeholder_en = VALUES(placeholder_en),
  placeholder_ar = VALUES(placeholder_ar),
  unit           = VALUES(unit);

INSERT INTO category_attribute_options (id, attribute_id, value_en, value_ar, display_order) VALUES
  (11011, 1103, '8 GB',  '8 جيجابايت',  1),
  (11012, 1103, '16 GB', '16 جيجابايت', 2),
  (11013, 1103, '32 GB', '32 جيجابايت', 3),
  (11014, 1103, '64 GB', '64 جيجابايت', 4),
  (11021, 1104, '256 GB', '256 جيجابايت', 1),
  (11022, 1104, '512 GB', '512 جيجابايت', 2),
  (11023, 1104, '1 TB',   '1 تيرابايت',   3),
  (11024, 1104, '2 TB',   '2 تيرابايت',   4)
ON DUPLICATE KEY UPDATE value_en = VALUES(value_en), value_ar = VALUES(value_ar), display_order = VALUES(display_order);

-- =============================================================================
-- ELECTRONICS → Television & Audio (id 103)
-- =============================================================================
INSERT INTO category_attributes
  (id, category_id, field_name, label_en, label_ar, field_type, is_required, display_order, placeholder_en, placeholder_ar, unit)
VALUES
  (1201, 103, 'brand',      'Brand',      'العلامة التجارية', 'text',   TRUE,  1, 'e.g. Samsung, LG, Sony', 'مثال: سامسونج، إل جي، سوني', ''),
  (1202, 103, 'model',      'Model',      'الموديل',           'text',   FALSE, 2, 'e.g. QN90C',             'مثال: QN90C',                ''),
  (1203, 103, 'resolution', 'Resolution', 'الدقة',             'select', FALSE, 3, 'Select resolution',       'اختر الدقة',                 '')
ON DUPLICATE KEY UPDATE
  category_id    = VALUES(category_id),
  field_name     = VALUES(field_name),
  label_en       = VALUES(label_en),
  label_ar       = VALUES(label_ar),
  field_type     = VALUES(field_type),
  is_required    = VALUES(is_required),
  display_order  = VALUES(display_order),
  placeholder_en = VALUES(placeholder_en),
  placeholder_ar = VALUES(placeholder_ar),
  unit           = VALUES(unit);

INSERT INTO category_attribute_options (id, attribute_id, value_en, value_ar, display_order) VALUES
  (12031, 1203, 'HD',        'HD',          1),
  (12032, 1203, 'Full HD',   'Full HD',     2),
  (12033, 1203, '4K UHD',    '4K UHD',      3),
  (12034, 1203, '8K',        '8K',          4)
ON DUPLICATE KEY UPDATE value_en = VALUES(value_en), value_ar = VALUES(value_ar), display_order = VALUES(display_order);

-- =============================================================================
-- ELECTRONICS → Cameras (id 104)
-- =============================================================================
INSERT INTO category_attributes
  (id, category_id, field_name, label_en, label_ar, field_type, is_required, display_order, placeholder_en, placeholder_ar, unit)
VALUES
  (1301, 104, 'brand',       'Brand',       'العلامة التجارية', 'text',   TRUE,  1, 'e.g. Canon, Nikon, Sony', 'مثال: كانون، نيكون، سوني', ''),
  (1302, 104, 'camera_type', 'Camera Type', 'نوع الكاميرا',      'select', FALSE, 2, 'Select camera type',      'اختر نوع الكاميرا',        ''),
  (1303, 104, 'megapixels',  'Megapixels',  'الدقة (ميجابكسل)',  'number', FALSE, 3, 'e.g. 24',                 'مثال: 24',                 'MP')
ON DUPLICATE KEY UPDATE
  category_id    = VALUES(category_id),
  field_name     = VALUES(field_name),
  label_en       = VALUES(label_en),
  label_ar       = VALUES(label_ar),
  field_type     = VALUES(field_type),
  is_required    = VALUES(is_required),
  display_order  = VALUES(display_order),
  placeholder_en = VALUES(placeholder_en),
  placeholder_ar = VALUES(placeholder_ar),
  unit           = VALUES(unit);

INSERT INTO category_attribute_options (id, attribute_id, value_en, value_ar, display_order) VALUES
  (13021, 1302, 'DSLR',                'DSLR',          1),
  (13022, 1302, 'Mirrorless',          'بدون مرآة',     2),
  (13023, 1302, 'Point & Shoot',       'كاميرا مدمجة',  3),
  (13024, 1302, 'Action Camera',       'كاميرا أكشن',   4),
  (13025, 1302, 'Drone',               'طائرة مسيرة',   5)
ON DUPLICATE KEY UPDATE value_en = VALUES(value_en), value_ar = VALUES(value_ar), display_order = VALUES(display_order);
