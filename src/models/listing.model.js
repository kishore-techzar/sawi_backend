import pool from '../config/database.js';

/**
 * 1. Fetch dynamic attributes for a category / subcategory
 */
export const getCategoryAttributesModel = async (categoryId, subcategoryId = null, lang = 'en') => {
    const ids = [categoryId];
    if (subcategoryId) ids.push(subcategoryId);

    const [attributes] = await pool.query(
        `SELECT 
            ca.id,
            ca.category_id,
            ca.field_name,
            ca.label_en,
            ca.label_ar,
            ca.field_type,
            ca.is_required,
            ca.display_order,
            ca.placeholder_en,
            ca.placeholder_ar,
            ca.unit
         FROM category_attributes ca
         WHERE ca.category_id IN (?)
         ORDER BY ca.display_order ASC, ca.id ASC`,
        [ids]
    );

    if (attributes.length === 0) return [];

    const attributeIds = attributes.map(a => a.id);
    const [options] = await pool.query(
        `SELECT 
            cao.id,
            cao.attribute_id,
            cao.value_en,
            cao.value_ar,
            cao.display_order
         FROM category_attribute_options cao
         WHERE cao.attribute_id IN (?)
         ORDER BY cao.display_order ASC, cao.id ASC`,
        [attributeIds]
    );

    const optionsMap = {};
    for (const opt of options) {
        if (!optionsMap[opt.attribute_id]) {
            optionsMap[opt.attribute_id] = [];
        }
        optionsMap[opt.attribute_id].push({
            id: opt.id,
            value_en: opt.value_en,
            value_ar: opt.value_ar,
            value: lang === 'ar' ? opt.value_ar : opt.value_en,
        });
    }

    return attributes.map(attr => ({
        id: attr.id,
        category_id: attr.category_id,
        field_name: attr.field_name,
        label: lang === 'ar' ? attr.label_ar : attr.label_en,
        label_en: attr.label_en,
        label_ar: attr.label_ar,
        field_type: attr.field_type,
        is_required: Boolean(attr.is_required),
        placeholder: lang === 'ar' ? attr.placeholder_ar : attr.placeholder_en,
        unit: attr.unit,
        options: optionsMap[attr.id] || [],
    }));
};

/**
 * 2. Create listing with images and dynamic attributes atomically
 */
export const createListingModel = async ({
    userId,
    categoryId,
    subcategoryId,
    title,
    description,
    price,
    currency,
    itemCondition,
    country,
    emirate,
    city,
    areaName,
    address,
    lat,
    lng,
    images = [],
    attributes = {},
    status = 'active',
}) => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        // For testing duplicate title
        const duplicate = await findUserActiveListingByTitle(userId, title, null, connection);
        if (duplicate) {
            const err = new Error('You already have an active listing with this title');
            err.statusCode = 409;
            err.code = 'DUPLICATE_LISTING_TITLE';
            throw err;
        }

        // Insert into listings table
        const insertListingSql = `
            INSERT INTO listings (
                user_id,
                category_id,
                subcategory_id,
                title,
                description,
                price,
                currency,
                item_condition,
                status,
                country,
                emirate,
                city,
                area_name,
                address,
                lat,
                lng
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;

        const [listingResult] = await connection.execute(insertListingSql, [
            userId,
            categoryId,
            subcategoryId,
            title,
            description,
            price,
            currency,
            itemCondition,
            status,
            country,
            emirate,
            city,
            areaName,
            address,
            lat,
            lng,
        ]);

        const listingId = listingResult.insertId;

        // Insert images
        if (images && images.length > 0) {
            for (let i = 0; i < images.length; i++) {
                const imgUrl = images[i];
                const isPrimary = i === 0 ? 1 : 0;
                await connection.execute(
                    `INSERT INTO listing_images (listing_id, image_url, display_order, is_primary)
                     VALUES (?, ?, ?, ?)`,
                    [listingId, imgUrl, i + 1, isPrimary]
                );
            }
        }

        // Insert category dynamic attribute values
        const attributeKeys = Object.keys(attributes || {});
        if (attributeKeys.length > 0) {
            // Find attribute definitions for verification
            const [attrDefs] = await connection.query(
                `SELECT id, field_name FROM category_attributes WHERE category_id IN (?, ?)`,
                [categoryId, subcategoryId]
            );

            const attrDefMap = {};
            for (const def of attrDefs) {
                attrDefMap[def.field_name] = def.id;
            }

            for (const key of attributeKeys) {
                const val = attributes[key];
                const attrId = attrDefMap[key];
                if (attrId && val !== undefined && val !== null && val !== '') {
                    const stringVal = typeof val === 'object' ? JSON.stringify(val) : String(val);
                    await connection.execute(
                        `INSERT INTO listing_attribute_values (listing_id, attribute_id, field_name, attribute_value)
                         VALUES (?, ?, ?, ?)`,
                        [listingId, attrId, key, stringVal]
                    );
                }
            }
        }

        await connection.commit();
        return listingId;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

/**
 * Update an existing listing atomically (listing details, images, dynamic attributes)
 */
export const updateListingModel = async (listingId, updateData) => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const fieldsToUpdate = {};
        const allowedColumns = [
            'category_id',
            'subcategory_id',
            'title',
            'description',
            'price',
            'currency',
            'item_condition',
            'status',
            'country',
            'emirate',
            'city',
            'area_name',
            'address',
            'lat',
            'lng',
        ];

        for (const col of allowedColumns) {
            if (updateData[col] !== undefined) {
                fieldsToUpdate[col] = updateData[col];
            }
        }

        // Handle camelCase variants if passed
        if (updateData.itemCondition !== undefined) fieldsToUpdate['item_condition'] = updateData.itemCondition;
        if (updateData.areaName !== undefined) fieldsToUpdate['area_name'] = updateData.areaName;
        if (updateData.categoryId !== undefined) fieldsToUpdate['category_id'] = updateData.categoryId;
        if (updateData.subcategoryId !== undefined) fieldsToUpdate['subcategory_id'] = updateData.subcategoryId;

        if (Object.keys(fieldsToUpdate).length > 0) {
            const setClauses = Object.keys(fieldsToUpdate).map(col => `${col} = ?`).join(', ');
            const values = Object.values(fieldsToUpdate);
            await connection.execute(
                `UPDATE listings SET ${setClauses}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
                [...values, listingId]
            );
        }

        // Update images if provided
        if (Array.isArray(updateData.images) && updateData.images.length > 0) {
            await connection.execute(`DELETE FROM listing_images WHERE listing_id = ?`, [listingId]);
            for (let i = 0; i < updateData.images.length; i++) {
                const imgUrl = updateData.images[i];
                const isPrimary = i === 0 ? 1 : 0;
                await connection.execute(
                    `INSERT INTO listing_images (listing_id, image_url, display_order, is_primary)
                     VALUES (?, ?, ?, ?)`,
                    [listingId, imgUrl, i + 1, isPrimary]
                );
            }
        }

        // Update dynamic attributes if provided
        if (updateData.attributes && typeof updateData.attributes === 'object') {
            await connection.execute(`DELETE FROM listing_attribute_values WHERE listing_id = ?`, [listingId]);

            const [listingRow] = await connection.query(
                `SELECT category_id, subcategory_id FROM listings WHERE id = ? LIMIT 1`,
                [listingId]
            );
            if (listingRow.length > 0) {
                const catId = fieldsToUpdate.category_id || listingRow[0].category_id;
                const subId = fieldsToUpdate.subcategory_id || listingRow[0].subcategory_id;

                const [attrDefs] = await connection.query(
                    `SELECT id, field_name FROM category_attributes WHERE category_id IN (?, ?)`,
                    [catId, subId]
                );

                const attrDefMap = {};
                for (const def of attrDefs) {
                    attrDefMap[def.field_name] = def.id;
                }

                for (const [key, val] of Object.entries(updateData.attributes)) {
                    const attrId = attrDefMap[key];
                    if (attrId && val !== undefined && val !== null && val !== '') {
                        const stringVal = typeof val === 'object' ? JSON.stringify(val) : String(val);
                        await connection.execute(
                            `INSERT INTO listing_attribute_values (listing_id, attribute_id, field_name, attribute_value)
                             VALUES (?, ?, ?, ?)`,
                            [listingId, attrId, key, stringVal]
                        );
                    }
                }
            }
        }

        await connection.commit();
        return true;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

/**
 * Delete listing (Hard delete: CASCADE removes images and attribute values)
 */
export const deleteListingModel = async (listingId) => {
    const [result] = await pool.execute(`DELETE FROM listings WHERE id = ?`, [listingId]);
    return result.affectedRows > 0;
};

/**
 * Update listing status (e.g. mark as 'sold', 'active', 'archived')
 */
export const updateListingStatusModel = async (listingId, status) => {
    const [result] = await pool.execute(
        `UPDATE listings SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [status, listingId]
    );
    return result.affectedRows > 0;
};

/**
 * 3. Get Listing by ID with full details, images, and user seller profile
 */
export const getListingByIdModel = async (listingId, lang = 'en') => {
    const [rows] = await pool.query(
        `SELECT 
            l.id,
            l.user_id,
            l.category_id,
            l.subcategory_id,
            l.title,
            l.description,
            l.price,
            l.currency,
            l.item_condition,
            l.status,
            l.country,
            l.emirate,
            l.city,
            l.area_name,
            l.address,
            l.lat,
            l.lng,
            l.views_count,
            l.favorites_count,
            l.featured,
            l.created_at,
            l.updated_at,
            cat.name_en AS category_name_en,
            cat.name_ar AS category_name_ar,
            sub.name_en AS subcategory_name_en,
            sub.name_ar AS subcategory_name_ar,
            u.name AS seller_name,
            u.avatar_url AS seller_avatar,
            u.phone AS seller_phone,
            up.area_name AS seller_area_name,
            up.emirate AS seller_emirate
         FROM listings l
         INNER JOIN categories cat ON cat.id = l.category_id
         INNER JOIN categories sub ON sub.id = l.subcategory_id
         INNER JOIN users u ON u.id = l.user_id
         LEFT JOIN user_profiles up ON up.user_id = u.id
         WHERE l.id = ?
         LIMIT 1`,
        [listingId]
    );

    if (rows.length === 0) return null;
    const listing = rows[0];

    // Fetch images
    const [images] = await pool.query(
        `SELECT id, image_url, display_order, is_primary
         FROM listing_images
         WHERE listing_id = ?
         ORDER BY display_order ASC, id ASC`,
        [listingId]
    );

    // Fetch dynamic attributes
    const [attributes] = await pool.query(
        `SELECT 
            lav.attribute_id,
            lav.field_name,
            lav.attribute_value,
            ca.label_en,
            ca.label_ar,
            ca.field_type,
            ca.unit
         FROM listing_attribute_values lav
         INNER JOIN category_attributes ca ON ca.id = lav.attribute_id
         WHERE lav.listing_id = ?`,
        [listingId]
    );

    listing.category_name = lang === 'ar' ? listing.category_name_ar : listing.category_name_en;
    listing.subcategory_name = lang === 'ar' ? listing.subcategory_name_ar : listing.subcategory_name_en;
    listing.images = images;
    listing.attributes = attributes.map(a => ({
        attribute_id: a.attribute_id,
        field_name: a.field_name,
        label: lang === 'ar' ? a.label_ar : a.label_en,
        value: a.attribute_value,
        field_type: a.field_type,
        unit: a.unit,
    }));

    return listing;
};

/**
 * 4. List and search marketplace listings
 */
export const listListingsModel = async ({
    userId,
    excludeUserId,
    categoryId,
    subcategoryId,
    search,
    emirate,
    minPrice,
    maxPrice,
    condition,
    status = 'active',
    sortBy = 'newest',
    page = 1,
    limit = 20,
    lat,
    lng,
    radiusKm = 50,
    lang = 'en'
}) => {
    const conditions = [];
    const params = [];

    // Filter by status (default is active, or 'sold', 'all' etc.)
    if (status && status !== 'all') {
        conditions.push('l.status = ?');
        params.push(status);
    } else {
        // If 'all', do not show archived or hidden unless requested
        conditions.push("l.status IN ('active', 'sold')");
    }

    // Filter by specific user (for My Profile -> My Listings)
    if (userId) {
        conditions.push('l.user_id = ?');
        params.push(Number(userId));
    }

    // Exclude current user's own listings if browsing other people's posts
    if (excludeUserId) {
        conditions.push('l.user_id != ?');
        params.push(Number(excludeUserId));
    }

    if (categoryId) {
        conditions.push('l.category_id = ?');
        params.push(Number(categoryId));
    }
    if (subcategoryId) {
        conditions.push('l.subcategory_id = ?');
        params.push(Number(subcategoryId));
    }
    if (search && search.trim()) {
        conditions.push('(l.title LIKE ? OR l.description LIKE ?)');
        const term = `%${search.trim()}%`;
        params.push(term, term);
    }
    if (emirate && emirate.trim()) {
        conditions.push('l.emirate = ?');
        params.push(emirate.trim());
    }
    if (minPrice !== undefined && minPrice !== null) {
        conditions.push('l.price >= ?');
        params.push(Number(minPrice));
    }
    if (maxPrice !== undefined && maxPrice !== null) {
        conditions.push('l.price <= ?');
        params.push(Number(maxPrice));
    }
    if (condition && condition.trim()) {
        conditions.push('l.item_condition = ?');
        params.push(condition.trim());
    }

    // Radius / Haversine formula if lat and lng provided
    let distanceField = '0 AS distance_km';
    if (lat && lng) {
        distanceField = `
            (6371 * acos(
                cos(radians(?)) * cos(radians(l.lat)) *
                cos(radians(l.lng) - radians(?)) +
                sin(radians(?)) * sin(radians(l.lat))
            )) AS distance_km
        `;
        params.unshift(Number(lat), Number(lng), Number(lat));
        conditions.push(`
            (6371 * acos(
                cos(radians(${Number(lat)})) * cos(radians(l.lat)) *
                cos(radians(l.lng) - radians(${Number(lng)})) +
                sin(radians(${Number(lat)})) * sin(radians(l.lat))
            )) <= ?
        `);
        params.push(Number(radiusKm));
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    // Count query
    const [countResult] = await pool.query(
        `SELECT COUNT(*) AS total FROM listings l ${whereClause}`,
        params
    );
    const total = countResult[0]?.total || 0;

    let orderClause = 'ORDER BY l.created_at DESC';
    if (sortBy === 'price_asc') orderClause = 'ORDER BY l.price ASC';
    else if (sortBy === 'price_desc') orderClause = 'ORDER BY l.price DESC';
    else if (sortBy === 'popular') orderClause = 'ORDER BY l.views_count DESC, l.favorites_count DESC';

    const offset = (Number(page) - 1) * Number(limit);

    const [rows] = await pool.query(
        `SELECT 
            l.id,
            l.user_id,
            l.category_id,
            l.subcategory_id,
            l.title,
            l.description,
            l.price,
            l.currency,
            l.item_condition,
            l.status,
            l.emirate,
            l.city,
            l.area_name,
            l.created_at,
            ${distanceField},
            (SELECT li.image_url FROM listing_images li WHERE li.listing_id = l.id ORDER BY li.is_primary DESC, li.display_order ASC LIMIT 1) AS primary_image,
            u.name AS seller_name,
            COALESCE(up.avatar_url, u.avatar_url) AS seller_avatar,
            ${lang === 'ar' ? 'cat.name_ar' : 'cat.name_en'} AS category_name,
            ${lang === 'ar' ? 'sub.name_ar' : 'sub.name_en'} AS subcategory_name
         FROM listings l
         INNER JOIN users u ON u.id = l.user_id
         LEFT JOIN user_profiles up ON up.user_id = u.id
         LEFT JOIN categories cat ON cat.id = l.category_id
         LEFT JOIN categories sub ON sub.id = l.subcategory_id
         ${whereClause}
         ${orderClause}
         LIMIT ? OFFSET ?`,
        [...params, Number(limit), Number(offset)]
    );

    if (rows.length > 0) {
        const listingIds = rows.map((r) => r.id);
        const [imageRows] = await pool.query(
            `SELECT id, listing_id, image_url, display_order, is_primary
             FROM listing_images
             WHERE listing_id IN (?)
             ORDER BY is_primary DESC, display_order ASC`,
            [listingIds]
        );
        const imagesByListing = new Map();
        for (const img of imageRows) {
            if (!imagesByListing.has(img.listing_id)) {
                imagesByListing.set(img.listing_id, []);
            }
            imagesByListing.get(img.listing_id).push({
                id: img.id,
                image_url: img.image_url,
                display_order: img.display_order,
                is_primary: img.is_primary,
            });
        }
        for (const row of rows) {
            row.images = imagesByListing.get(row.id) || [];
        }
    }

    return {
        listings: rows,
        pagination: {
            page: Number(page),
            limit: Number(limit),
            total,
            totalPages: Math.ceil(total / Number(limit)) || 1,
        },
    };
};

// Check if this user already has an active/pending listing with the same title
export const findUserActiveListingByTitle = async (userId, title, excludeListingId = null, conn = pool) => {
    const normalizedTitle = String(title || '').trim().toLowerCase();
    if (!normalizedTitle) return null;

    let sql = `
        SELECT id, title, status
        FROM listings
        WHERE user_id = ?
          AND LOWER(TRIM(title)) = ?
          AND status IN ('active', 'pending')
    `;
    const params = [Number(userId), normalizedTitle];

    if (excludeListingId) {
        sql += ` AND id != ?`;
        params.push(Number(excludeListingId));
    }

    sql += ` LIMIT 1`;

    const [rows] = await conn.query(sql, params);
    return rows[0] || null;
};

export const findPendingReportByUser = async (listingId, reporterId) => {
    const [rows] = await pool.query(
        `SELECT id FROM reported_content
         WHERE listing_id = ? AND reporter_id = ? AND status = 'pending'
         LIMIT 1`,
        [Number(listingId), Number(reporterId)]
    );
    return rows[0] || null;
};

export const createListingReport = async (listingId, reporterId, reason, details = null, reportedUserId = null) => {
    const [result] = await pool.execute(
        `INSERT INTO reported_content (listing_id, reporter_id, reported_user_id, reason, details, status)
         VALUES (?, ?, ?, ?, ?, 'pending')`,
        [Number(listingId), Number(reporterId), reportedUserId ? Number(reportedUserId) : null, reason, details || null]
    );
    return {
        id: result.insertId,
        listing_id: Number(listingId),
        reporter_id: Number(reporterId),
        reported_user_id: reportedUserId ? Number(reportedUserId) : null,
        reason,
        details: details || null,
        status: 'pending',
    };
};