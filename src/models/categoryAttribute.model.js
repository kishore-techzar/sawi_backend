import pool from '../config/database.js';

/**
 * List all attributes (with options) for a specific category
 */
export const getAttributesByCategoryId = async (categoryId) => {
    const [attributes] = await pool.query(
        `SELECT 
            id, category_id, field_name, label_en, label_ar,
            field_type, is_required, display_order,
            placeholder_en, placeholder_ar, unit, created_at, updated_at
         FROM category_attributes
         WHERE category_id = ?
         ORDER BY display_order ASC, id ASC`,
        [categoryId]
    );

    if (attributes.length === 0) return [];

    const attrIds = attributes.map((a) => a.id);
    const [options] = await pool.query(
        `SELECT id, attribute_id, value_en, value_ar, display_order
         FROM category_attribute_options
         WHERE attribute_id IN (?)
         ORDER BY display_order ASC, id ASC`,
        [attrIds]
    );

    const optionsMap = {};
    for (const opt of options) {
        if (!optionsMap[opt.attribute_id]) optionsMap[opt.attribute_id] = [];
        optionsMap[opt.attribute_id].push(opt);
    }

    return attributes.map((attr) => ({
        ...attr,
        is_required: Boolean(attr.is_required),
        options: optionsMap[attr.id] || [],
    }));
};

/**
 * Find single attribute by ID
 */
export const findAttributeById = async (attributeId) => {
    const [rows] = await pool.query(
        `SELECT * FROM category_attributes WHERE id = ? LIMIT 1`,
        [attributeId]
    );
    return rows[0] || null;
};

/**
 * Create a new category attribute + optional select options
 */
export const createCategoryAttributeModel = async (categoryId, data) => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const [result] = await connection.execute(
            `INSERT INTO category_attributes (
                category_id, field_name, label_en, label_ar,
                field_type, is_required, display_order,
                placeholder_en, placeholder_ar, unit
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                categoryId,
                data.field_name,
                data.label_en,
                data.label_ar || data.label_en,
                data.field_type,
                data.is_required ? 1 : 0,
                data.display_order || 0,
                data.placeholder_en || null,
                data.placeholder_ar || null,
                data.unit || null,
            ]
        );

        const attributeId = result.insertId;

        if (Array.isArray(data.options) && data.options.length > 0) {
            for (let i = 0; i < data.options.length; i++) {
                const opt = data.options[i];
                await connection.execute(
                    `INSERT INTO category_attribute_options (attribute_id, value_en, value_ar, display_order)
                     VALUES (?, ?, ?, ?)`,
                    [attributeId, opt.value_en, opt.value_ar || opt.value_en, opt.display_order ?? i + 1]
                );
            }
        }

        await connection.commit();
        return attributeId;
    } catch (err) {
        await connection.rollback();
        throw err;
    } finally {
        connection.release();
    }
};

/**
 * Update an existing category attribute + replace options if provided
 */
export const updateCategoryAttributeModel = async (attributeId, data) => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const fields = [];
        const values = [];
        const allowed = [
            'label_en',
            'label_ar',
            'field_type',
            'is_required',
            'display_order',
            'placeholder_en',
            'placeholder_ar',
            'unit',
        ];

        for (const key of allowed) {
            if (data[key] !== undefined) {
                fields.push(`${key} = ?`);
                values.push(key === 'is_required' ? (data[key] ? 1 : 0) : data[key]);
            }
        }

        if (fields.length > 0) {
            await connection.execute(
                `UPDATE category_attributes SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
                [...values, attributeId]
            );
        }

        if (Array.isArray(data.options)) {
            await connection.execute(
                `DELETE FROM category_attribute_options WHERE attribute_id = ?`,
                [attributeId]
            );
            for (let i = 0; i < data.options.length; i++) {
                const opt = data.options[i];
                await connection.execute(
                    `INSERT INTO category_attribute_options (attribute_id, value_en, value_ar, display_order)
                     VALUES (?, ?, ?, ?)`,
                    [attributeId, opt.value_en, opt.value_ar || opt.value_en, opt.display_order ?? i + 1]
                );
            }
        }

        await connection.commit();
        return true;
    } catch (err) {
        await connection.rollback();
        throw err;
    } finally {
        connection.release();
    }
};

/**
 * Delete a category attribute
 */
export const deleteCategoryAttributeModel = async (attributeId) => {
    const [result] = await pool.execute(
        `DELETE FROM category_attributes WHERE id = ?`,
        [attributeId]
    );
    return result.affectedRows > 0;
};
