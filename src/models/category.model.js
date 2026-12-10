import pool from '../config/database.js';

/**
 * Retrieves all categories with optional search, status filtering, and subcategories counts.
 * @param {Object} options
 */
export const getAllCategories = async ({
    search,
    status = 'all',
    parentId,
    include_subcategories = false,
    is_hidden,
    page = 1,
    limit = 10,
    sortBy = 'display_order',
    sortOrder = 'ASC',
} = {}) => {
    const conditions = [];
    const params = [];
    const hasSearch = Boolean(search && search.trim());

    // 1. Parent ID Filter:
    if (parentId === 'root' || parentId === 'null') {
        conditions.push('c.parent_id IS NULL');
    } else if (parentId && parentId !== 'all') {
        conditions.push('c.parent_id = ?');
        params.push(Number(parentId));
    } else if (!hasSearch && (parentId === undefined || parentId === null)) {
        conditions.push('c.parent_id IS NULL');
    }

    // 2. Status Filter
    if (status && status !== 'all') {
        conditions.push('c.status = ?');
        params.push(status);
    }

    // 2b. Hidden Filter (optional)
    if (is_hidden !== undefined && is_hidden !== 'all') {
        const isHiddenVal = is_hidden === true || is_hidden === 'true' || is_hidden === '1' ? 1 : 0;
        conditions.push('c.is_hidden = ?');
        params.push(isHiddenVal);
    }

    // 3. Search Filter (matches English name, Arabic name, or slug)
    if (hasSearch) {
        conditions.push('(c.name_en LIKE ? OR c.name_ar LIKE ? OR c.slug LIKE ?)');
        const searchTerm = `%${search.trim()}%`;
        params.push(searchTerm, searchTerm, searchTerm);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Count total records matching criteria
    const countQuery = `SELECT COUNT(*) AS total FROM categories c ${whereClause} `;
    const [countResult] = await pool.query(countQuery, params);
    const total = countResult[0]?.total || 0;

    // Safe sorting
    const validSortFields = {
        display_order: 'c.display_order',
        name_en: 'c.name_en',
        created_at: 'c.created_at',
        id: 'c.id',
    };
    const sortField = validSortFields[sortBy] || 'c.display_order';
    const orderDirection = sortOrder.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';

    const offset = (Number(page) - 1) * Number(limit);

    // Main select with subcategories count
    const selectQuery = `
    SELECT
      c.id,
      c.parent_id,
      c.name_en,
      c.name_ar,
      c.slug,
      c.image_url,
      c.status,
      c.is_hidden,
      c.display_order,
      c.created_by,
      c.updated_by,
      c.created_at,
      c.updated_at,
      p.name_en AS parent_name_en,
      p.name_ar AS parent_name_ar,
      creator.name AS created_by_name,
      updater.name AS updated_by_name,
      (SELECT COUNT(*) FROM categories sub WHERE sub.parent_id = c.id) AS subcategories_count,
      (SELECT COUNT(*) FROM listings l WHERE l.category_id = c.id AND l.status = 'active') AS live_posts_count
    FROM categories c
    LEFT JOIN categories p ON c.parent_id = p.id
    LEFT JOIN admins creator ON creator.id = c.created_by
    LEFT JOIN admins updater ON updater.id = c.updated_by
    ${whereClause}
    ORDER BY ${sortField} ${orderDirection}, c.id ASC
    LIMIT ? OFFSET ?
  `;

    const queryParams = [...params, Number(limit), Number(offset)];
    const [categories] = await pool.query(selectQuery, queryParams);

    if (include_subcategories && categories.length > 0) {
        const parentIds = categories.map((c) => c.id);
        const [subRows] = await pool.query(
            `SELECT
              c.id,
              c.parent_id,
              c.name_en,
              c.name_ar,
              c.slug,
              c.image_url,
              c.status,
              c.is_hidden,
              c.display_order,
              c.created_by,
              c.updated_by,
              c.created_at,
              c.updated_at,
              creator.name AS created_by_name,
              updater.name AS updated_by_name,
              (SELECT COUNT(*) FROM categories sub WHERE sub.parent_id = c.id) AS subcategories_count,
              (SELECT COUNT(*) FROM listings l WHERE l.subcategory_id = c.id AND l.status = 'active') AS live_posts_count
            FROM categories c
            LEFT JOIN admins creator ON creator.id = c.created_by
            LEFT JOIN admins updater ON updater.id = c.updated_by
            WHERE c.parent_id IN (?)
            ORDER BY c.display_order ASC, c.id ASC`,
            [parentIds]
        );

        const subsByParent = {};
        for (const sub of subRows) {
            if (!subsByParent[sub.parent_id]) {
                subsByParent[sub.parent_id] = [];
            }
            subsByParent[sub.parent_id].push(sub);
        }

        for (const cat of categories) {
            cat.subcategories = subsByParent[cat.id] || [];
        }
    }

    return {
        categories,
        total,
        page: Number(page),
        limit: Number(limit),
        totalPages: Math.ceil(total / Number(limit)) || 1,
    };
};

/**
 * Finds a single category by ID and fetches its immediate subcategories
 * GET /api/v1/categories/:id
 */
export const findCategoryById = async (id) => {
    const [rows] = await pool.query(
        `SELECT 
      c.*,
      p.name_en AS parent_name_en,
      p.name_ar AS parent_name_ar,
      (SELECT COUNT(*) FROM categories sub WHERE sub.parent_id = c.id) AS subcategories_count
     FROM categories c
     LEFT JOIN categories p ON c.parent_id = p.id
     WHERE c.id = ? 
     LIMIT 1`,
        [id]
    );

    if (rows.length === 0) return null;

    const category = rows[0];

    // Fetch subcategories if this is a parent category
    const [subcategories] = await pool.query(
        `SELECT 
      id,
      parent_id,
      name_en,
      name_ar,
      slug,
      image_url,
      status,
      is_hidden,
      display_order,
      created_at,
      updated_at,
      (SELECT COUNT(*) FROM listings l WHERE l.subcategory_id = categories.id AND l.status = 'active') AS live_posts_count
     FROM categories
     WHERE parent_id = ?
     ORDER BY display_order ASC, id ASC`,
        [category.id]
    );

    category.subcategories = subcategories;
    return category;
};

/**
 * Finds category by slug (for uniqueness checking and routing)
 * @param {string} slug
 * @param {number|null} excludeId
 * @returns {Promise<Object|null>}
 */
export const findCategoryBySlug = async (slug, excludeId = null) => {
    let query = 'SELECT id, slug, name_en, name_ar FROM categories WHERE slug = ?';
    const params = [slug];

    if (excludeId) {
        query += ' AND id != ?';
        params.push(excludeId);
    }

    query += ' LIMIT 1';
    const [rows] = await pool.query(query, params);
    return rows[0] || null;
};

/**
 * Checks if a category or subcategory with the same name already exists at the same hierarchy level.
 * Prevents duplicate category/subcategory names.
 *
 * @param {string} nameEn - English name
 * @param {string|null} nameAr - Arabic name
 * @param {number|null} parentId - null for root categories, or parent ID for subcategories
 * @param {number|null} excludeId - Category ID to exclude when checking during updates
 * @returns {Promise<Object|null>} Existing duplicate category or null
 */
export const findDuplicateCategory = async (nameEn, nameAr = null, parentId = null, excludeId = null) => {
    const conditions = [];
    const params = [];

    // Name clash check: Case-insensitive for English, exact trimmed for Arabic
    const nameConditions = [];
    if (nameEn && nameEn.trim()) {
        nameConditions.push('LOWER(TRIM(c.name_en)) = LOWER(TRIM(?))');
        params.push(nameEn.trim());
    }
    if (nameAr && nameAr.trim()) {
        nameConditions.push('TRIM(c.name_ar) = TRIM(?)');
        params.push(nameAr.trim());
    }

    if (nameConditions.length === 0) return null;
    conditions.push(`(${nameConditions.join(' OR ')})`);

    // Hierarchy level scope:
    if (parentId === null || parentId === undefined) {
        conditions.push('c.parent_id IS NULL');
    } else {
        conditions.push('c.parent_id = ?');
        params.push(Number(parentId));
    }

    if (excludeId) {
        conditions.push('c.id != ?');
        params.push(Number(excludeId));
    }

    const query = `
        SELECT c.id, c.parent_id, c.name_en, c.name_ar, c.slug 
        FROM categories c
        WHERE ${conditions.join(' AND ')}
        LIMIT 1
    `;

    const [rows] = await pool.query(query, params);
    return rows[0] || null;
};

/**
 * Inserts a new Category or Subcategory
 * @param {Object} categoryData
 * @returns {Promise<number>} Inserted Category ID
 */
export const createCategory = async ({
    parent_id = null,
    name_en,
    name_ar,
    slug,
    image_url = null,
    status = 'active',
    is_hidden = 0,
    display_order = 0,
    created_by = null,
    updated_by = null,
}) => {
    const hiddenVal = is_hidden ? 1 : (status === 'inactive' ? 1 : 0);
    const finalStatus = hiddenVal ? 'inactive' : (status || 'active');

    const [result] = await pool.query(
        `INSERT INTO categories
        (
            parent_id,
            name_en,
            name_ar,
            slug,
            image_url,
            status,
            is_hidden,
            display_order,
            created_by,
            updated_by
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            parent_id || null,
            name_en,
            name_ar,
            slug,
            image_url || null,
            finalStatus,
            hiddenVal,
            display_order ?? 0,
            created_by || null,
            updated_by || null,
        ]
    );

    return result.insertId;
};

/**
 * Updates an existing category
 * @param {number} id
 * @param {Object} updateData
 * @returns {Promise<void>}
 */
export const updateCategory = async (id, updateData) => {
    const allowedFields = [
        'parent_id',
        'name_en',
        'name_ar',
        'slug',
        'image_url',
        'status',
        'is_hidden',
        'display_order',
        'updated_by',
    ];

    const setClauses = [];
    const params = [];

    for (const field of allowedFields) {
        if (updateData[field] !== undefined) {
            setClauses.push(`${field} = ?`);
            params.push(updateData[field]);
        }
    }

    if (!setClauses.length) return;

    params.push(id);

    await pool.query(
        `UPDATE categories
     SET ${setClauses.join(', ')}
     WHERE id = ?`,
        params
    );
};

/**
 * Updates category status (active/inactive) and syncs is_hidden
 * @param {number} id
 * @param {string} status
 * @param {number|null} adminId
 * @returns {Promise<void>}
 */
export const updateCategoryStatus = async (id, status, adminId = null) => {
    const isHidden = status === 'inactive' ? 1 : 0;
    await pool.query(
        `UPDATE categories
         SET status = ?, is_hidden = ?, updated_by = ?
         WHERE id = ?`,
        [status, isHidden, adminId || null, id]
    );
};

/**
 * Updates category hide state (sets is_hidden and syncs status to active/inactive)
 * @param {number} id
 * @param {boolean|number} isHidden
 * @param {number|null} adminId
 * @returns {Promise<void>}
 */
export const updateCategoryHideStatus = async (id, isHidden, adminId = null) => {
    const hiddenVal = isHidden ? 1 : 0;
    const statusVal = hiddenVal ? 'inactive' : 'active';
    await pool.query(
        `UPDATE categories
         SET is_hidden = ?, status = ?, updated_by = ?
         WHERE id = ?`,
        [hiddenVal, statusVal, adminId || null, id]
    );
};

/**
 * Deletes a category by ID (foreign key cascade deletes subcategories)
 * @param {number} id
 * @returns {Promise<boolean>}
 */
export const deleteCategory = async (id) => {
    const [result] = await pool.query('DELETE FROM categories WHERE id = ?', [id]);
    return result.affectedRows > 0;
};

/**
 * Mobile / User App Category Hierarchy Flow
 * Returns all active main categories with their nested active subcategories.
 * Includes localized name and description according to lang parameter.
 *
 * @param {string} lang ('en' or 'ar')
 * @returns {Promise<Array>}
 */
export const getUserCategoriesHierarchy = async (lang = 'en') => {
    // 1. Fetch active top-level categories
    const [parents] = await pool.query(`
    SELECT 
      c.id,
      c.name_en,
      c.name_ar,
      c.slug,
      c.image_url,
      c.status,
      c.is_hidden,
      c.display_order,
      (SELECT COUNT(*) FROM categories sub WHERE sub.parent_id = c.id AND sub.status = 'active' AND sub.is_hidden = 0) AS subcategories_count,
      (SELECT COUNT(*) FROM listings l WHERE l.category_id = c.id AND l.status = 'active') AS listings_count
    FROM categories c
    WHERE c.parent_id IS NULL AND c.status = 'active' AND c.is_hidden = 0
    ORDER BY c.display_order ASC, c.id ASC
  `);

    if (parents.length === 0) return [];

    // 2. Fetch all active subcategories for these parents
    const parentIds = parents.map((p) => p.id);
    const [subcategories] = await pool.query(
        `SELECT 
      s.id,
      s.parent_id,
      s.name_en,
      s.name_ar,
      s.slug,
      s.image_url,
      s.status,
      s.is_hidden,
      s.display_order,
      (SELECT COUNT(*) FROM listings l WHERE l.subcategory_id = s.id AND l.status = 'active') AS listings_count
     FROM categories s
     WHERE s.parent_id IN (?) AND s.status = 'active' AND s.is_hidden = 0
     ORDER BY s.display_order ASC, s.id ASC`,
        [parentIds]
    );

    // 3. Map subcategories under their parents with bilingual and localized outputs
    const subcategoryMap = {};
    for (const sub of subcategories) {
        if (!subcategoryMap[sub.parent_id]) {
            subcategoryMap[sub.parent_id] = [];
        }

        subcategoryMap[sub.parent_id].push({
            id: sub.id,
            name_en: sub.name_en,
            name_ar: sub.name_ar,
            name: lang === 'ar' ? sub.name_ar : sub.name_en,
            slug: sub.slug,
            image_url: sub.image_url,
            listings_count: sub.listings_count,
        });
    }

    return parents.map((parent) => ({
        id: parent.id,
        name_en: parent.name_en,
        name_ar: parent.name_ar,
        name: lang === 'ar' ? parent.name_ar : parent.name_en,
        slug: parent.slug,
        image_url: parent.image_url,
        listings_count: parent.listings_count,
        subcategories_count: parent.subcategories_count,
        subcategories: subcategoryMap[parent.id] || [],
    }));
};

/**
 * Deactivate a main category and all its direct subcategories.
 * Does not hard-delete or change parent_id.
 */
export const deactivateChildCategories = async (parentId, adminId = null) => {
    const [result] = await pool.query(
        `UPDATE categories SET status = 'inactive', is_hidden = 1, updated_by = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? OR parent_id = ?`,
        [adminId, parentId, parentId]
    );

    return result.affectedRows;
};