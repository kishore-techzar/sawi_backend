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
  description_en TEXT NULL,
  description_ar TEXT NULL,
  icon_url VARCHAR(500) NULL,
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
INSERT INTO categories (id, parent_id, name_en, name_ar, slug, description_en, description_ar, icon_url, image_url, status, display_order)
VALUES
(1, NULL, 'Electronics', 'إلكترونيات', 'electronics', 'Explore smartphones, laptops, electronics and gadgets', 'تصفح أحدث الهواتف الذكية وأجهزة الكمبيوتر والإلكترونيات', 'Smartphone', '/Assets/Categories/electronics.jpg', 'active', 1),
(2, NULL, 'Cars', 'سيارات', 'cars', 'Buy and sell new and used cars in UAE', 'بيع وشراء السيارات الجديدة والمستعملة في الإمارات', 'Car', '/Assets/Categories/cars.jpg', 'active', 2),
(3, NULL, 'Real Estate', 'عقارات', 'real-estate', 'Apartments, villas, and commercial properties for rent and sale', 'شقق، فلل، وعقارات تجارية للإيجار والبيع', 'Building', '/Assets/Categories/real_estate.jpg', 'active', 3),
(4, NULL, 'Home & Living', 'أثاث وديكور', 'home-living', 'Modern home furniture, appliances, and interior decor', 'أثاث منزلي عصري، أجهزة، وديكورات داخلية', 'Home', '/Assets/Categories/home_living.jpg', 'active', 4),
(5, NULL, 'Fashion', 'موضة وأزياء', 'fashion', 'Trendy fashion, watches, luxury bags and clothing', 'أزياء عصرية، ساعات، حقائب فاخرة وملابس', 'Shirt', '/Assets/Categories/fashion.jpg', 'active', 5),
(6, NULL, 'Gaming', 'ألعاب الفيديو', 'gaming', 'Gaming consoles, PCs, video games and gaming accessories', 'منصات ألعاب، حواسيب ألعاب، ملحقات وألعاب فيديو', 'Gamepad2', '/Assets/Categories/gaming.jpg', 'active', 6)
ON DUPLICATE KEY UPDATE 
name_en = VALUES(name_en),
name_ar = VALUES(name_ar);

-- 5. Seed Subcategories under Electronics (parent_id = 1)
INSERT INTO categories (id, parent_id, name_en, name_ar, slug, description_en, description_ar, icon_url, status, display_order)
VALUES
(101, 1, 'Phones & Tablets', 'هواتف وأجهزة لوحية', 'phones-tablets', 'Smartphones, iPhones, iPads and Android tablets', 'هواتف ذكية، آيفون، آيباد وأجهزة لوحية', 'Smartphone', 'active', 1),
(102, 1, 'Laptops & Computers', 'أجهزة كمبيوتر ومحمولة', 'laptops-computers', 'MacBooks, Windows laptops, PC desktops and parts', 'أجهزة ماك بوك، لابتوبات ويندوز، وحواسيب مكتبية', 'Laptop', 'active', 2),
(103, 1, 'Television & Audio', 'تلفزيونات وأجهزة صوتية', 'television-audio', 'Smart TVs, soundbars, headphones, and home audio', 'تلفزيونات ذكية، مكبرات صوت، وسماعات رأس', 'Tv', 'active', 3),
(104, 1, 'Cameras', 'كاميرات وتصوير', 'cameras', 'DSLR cameras, lenses, action cameras, and drones', 'كاميرات احترافية، عدسات، وكاميرات حركة', 'Camera', 'active', 4)
ON DUPLICATE KEY UPDATE 
name_en = VALUES(name_en),
name_ar = VALUES(name_ar);

-- 6. Seed Subcategories under Cars (parent_id = 2)
INSERT INTO categories (id, parent_id, name_en, name_ar, slug, description_en, description_ar, icon_url, status, display_order)
VALUES
(201, 2, 'Used Cars', 'سيارات مستعملة', 'used-cars', 'Quality inspected pre-owned cars in Dubai and UAE', 'سيارات مستعملة بحالة ممتازة في دبي والإمارات', 'Car', 'active', 1),
(202, 2, 'New Cars', 'سيارات جديدة', 'new-cars', 'Brand new cars from authorized UAE dealerships', 'سيارات جديدة من الوكلاء المعتمدين', 'CarFront', 'active', 2),
(203, 2, 'Auto Parts & Accessories', 'قطع غيار وإكسسوارات', 'auto-parts-accessories', 'OEM parts, tires, rims, and car accessories', 'قطع غيار أصلية، إطارات، جنوط وإكسسوارات', 'Wrench', 'active', 3),
(204, 2, 'Motorcycles', 'دراجات نارية', 'motorcycles', 'Cruisers, sportbikes, and scooters', 'دراجات نارية رياضية وسكوترز', 'Bike', 'active', 4),
(205, 2, 'Heavy Vehicles', 'مركبات ثقيلة', 'heavy-vehicles', 'Trucks, trailers, buses and commercial vehicles', 'شاحنات ومعدات ثقيلة وباصات', 'Truck', 'active', 5),
(206, 2, 'Boats & Watercraft', 'قوارب ويخوت', 'boats-watercraft', 'Luxury yachts, speedboats, and jet skis', 'يخوت فاخرة، قوارب سريعة، وجت سكي', 'Ship', 'active', 6)
ON DUPLICATE KEY UPDATE 
name_en = VALUES(name_en),
name_ar = VALUES(name_ar);

-- 7. Seed Subcategories under Real Estate (parent_id = 3)
INSERT INTO categories (id, parent_id, name_en, name_ar, slug, description_en, description_ar, icon_url, status, display_order)
VALUES
(301, 3, 'Apartments for Rent', 'شقق للإيجار', 'apartments-rent', 'Studios, 1BHK, 2BHK and luxury penthouses', 'استوديوهات، شقق غرفة وصالة وغرفتين للإيجار', 'Building', 'active', 1),
(302, 3, 'Villas for Rent', 'فلل للإيجار', 'villas-rent', 'Stand-alone villas and townhouses for rent', 'فلل مستقلة وتاون هاوس راقية للإيجار', 'Home', 'active', 2),
(303, 3, 'Properties for Sale', 'عقارات للبيع', 'properties-sale', 'Apartments, villas, and lands for investment', 'شقق وفلل وأراضي استثمارية للبيع', 'Key', 'active', 3),
(304, 3, 'Commercial Properties', 'عقارات تجارية', 'commercial-properties', 'Offices, retail shops, and warehouses', 'مكاتب، محلات تجارية ومستودعات', 'Briefcase', 'active', 4),
(305, 3, 'Rooms for Rent', 'غرف مشتركة للإيجار', 'rooms-rent', 'Shared accommodation and private partitioned rooms', 'سكن مشترك وغرف خاصة للإيجار', 'Bed', 'active', 5)
ON DUPLICATE KEY UPDATE 
name_en = VALUES(name_en),
name_ar = VALUES(name_ar);

-- 8. Seed Subcategories under Home & Living (parent_id = 4)
INSERT INTO categories (id, parent_id, name_en, name_ar, slug, description_en, description_ar, icon_url, status, display_order)
VALUES
(401, 4, 'Furniture', 'أثاث', 'furniture', 'Sofas, beds, dining tables, and wardrobes', 'كنب، أسرّة، طاولات طعام، وخزائن', 'Sofa', 'active', 1),
(402, 4, 'Home Appliances', 'أجهزة منزلية', 'home-appliances', 'Fridges, washing machines, microwaves and ACs', 'ثلاجات، غسالات، ميكروويف ومكيفات', 'Refrigerator', 'active', 2),
(403, 4, 'Home Decor', 'ديكور منزلي', 'home-decor', 'Rugs, wall art, vases, clocks and mirrors', 'سجاد، لوحات جدارية، مزهريات ومرايا', 'Palette', 'active', 3),
(404, 4, 'Garden & Outdoor', 'حديقة وخارجية', 'garden-outdoor', 'Patio furniture, planters, and BBQ grills', 'جلسات حدائق، أحواض زرع، ومعدات شواء', 'Trees', 'active', 4),
(405, 4, 'Kitchenware', 'أدوات المطبخ', 'kitchenware', 'Cookware, dinner sets, and kitchen utensils', 'أواني طهي، أطقم عشاء ومستلزمات مطبخ', 'UtensilsCrossed', 'active', 5),
(406, 4, 'Lighting', 'إضاءة', 'lighting', 'Chandeliers, floor lamps, and smart LED lights', 'ثريات، مصابيح أرضية، وإضاءات ذكية', 'Lamp', 'active', 6),
(407, 4, 'Bedding & Bath', 'مفروشات وحمام', 'bedding-bath', 'Duvets, pillows, bed sheets, and towels', 'ألحفة، وسائد، ملايات، ومناشف', 'Bath', 'active', 7),
(408, 4, 'Tools & DIY', 'أدوات وتحسينات منزلية', 'tools-diy', 'Drills, toolkits, and home improvement gear', 'مثاقب، أطقم عدد، ومعدات تحسين المنزل', 'Hammer', 'active', 8)
ON DUPLICATE KEY UPDATE 
name_en = VALUES(name_en),
name_ar = VALUES(name_ar);

-- 9. Seed Subcategories under Fashion (parent_id = 5)
INSERT INTO categories (id, parent_id, name_en, name_ar, slug, description_en, description_ar, icon_url, status, display_order)
VALUES
(501, 5, 'Men\'s Clothing', 'ملابس رجالية', 'mens-clothing', 'Shirts, suits, casual wear, and traditional kandoras', 'قمصان، بدل، ملابس كاجوال وكندورة تقليدية', 'Shirt', 'active', 1),
(502, 5, 'Women\'s Clothing', 'ملابس نسائية', 'womens-clothing', 'Dresses, abayas, tops, and activewear', 'فساتين، عبايات، ملابس يومية وملابس رياضية', 'Sparkles', 'active', 2),
(503, 5, 'Watches & Jewelry', 'ساعات ومجوهرات', 'watches-jewelry', 'Luxury watches, gold jewelry, and diamonds', 'ساعات فاخرة، مجوهرات ذهبية وألماس', 'Watch', 'active', 3),
(504, 5, 'Bags & Shoes', 'حقائب وأحذية', 'bags-shoes', 'Designer handbags, sneakers, and leather shoes', 'حقائب يد ماركات، أحذية رياضية وجلدية', 'ShoppingBag', 'active', 4)
ON DUPLICATE KEY UPDATE 
name_en = VALUES(name_en),
name_ar = VALUES(name_ar);

-- 10. Seed Subcategories under Gaming (parent_id = 6)
INSERT INTO categories (id, parent_id, name_en, name_ar, slug, description_en, description_ar, icon_url, status, display_order)
VALUES
(601, 6, 'Consoles', 'منصات ألعاب', 'consoles', 'PlayStation 5, Xbox Series X, and Nintendo Switch', 'بلايستيشن 5، إكس بوكس ونينتندو سويتش', 'Gamepad2', 'active', 1),
(602, 6, 'Video Games', 'ألعاب فيديو', 'video-games', 'PS5, Xbox, PC, and Nintendo physical game discs', 'أقراص ألعاب بلايستيشن، إكس بوكس وبي سي', 'Disc', 'active', 2),
(603, 6, 'Gaming PC & Accessories', 'أجهزة ملحقات ألعاب', 'gaming-pc-accessories', 'Gaming monitors, mechanical keyboards, mice and headsets', 'شاشات ألعاب، لوحات مفاتيح ميكانيكية وسماعات', 'Monitor', 'active', 3)
ON DUPLICATE KEY UPDATE 
name_en = VALUES(name_en),
name_ar = VALUES(name_ar);
