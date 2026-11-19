import pool from '../config/database.js';
import { getPermissionsByRoleId } from './permission.model.js';

/**
 * Finds an admin by email including role details and permission slugs
 * @param {string} email
 * @returns {Promise<Object|null>}
 */
export const findAdminByEmail = async (email) => {
    const [rows] = await pool.query(
        `SELECT 
      a.id, 
      a.role_id, 
      a.name, 
      a.email, 
      a.password, 
      a.phone, 
      a.profile_image, 
      a.is_active, 
      a.last_login_at, 
      a.created_at, 
      a.updated_at,
      r.name AS role_name,
      r.slug AS role_slug,
      r.description AS role_description
    FROM admins a
    INNER JOIN roles r ON r.id = a.role_id
    WHERE a.email = ?
    LIMIT 1`,
        [email]
    );

    if (rows.length === 0) return null;

    const row = rows[0];
    const permissions = await getPermissionsByRoleId(row.role_id);

    return {
        id: row.id,
        role_id: row.role_id,
        name: row.name,
        email: row.email,
        password: row.password,
        phone: row.phone,
        profile_image: row.profile_image,
        avatar_url: row.profile_image,
        is_active: Boolean(row.is_active),
        last_login_at: row.last_login_at,
        created_at: row.created_at,
        updated_at: row.updated_at,
        role: {
            id: row.role_id,
            name: row.role_name,
            slug: row.role_slug,
            description: row.role_description,
        },
        permissions: permissions.map((p) => p.slug),
    };
};

/**
 * Finds an admin by ID (excludes password hash for safety)
 * @param {number|string} id
 * @returns {Promise<Object|null>}
 */
export const findAdminById = async (id) => {
    const [rows] = await pool.query(
        `SELECT 
      a.id, 
      a.role_id, 
      a.name, 
      a.email, 
      a.phone, 
      a.profile_image, 
      a.is_active, 
      a.last_login_at, 
      a.created_at, 
      a.updated_at,
      r.name AS role_name,
      r.slug AS role_slug,
      r.description AS role_description
    FROM admins a
    INNER JOIN roles r ON r.id = a.role_id
    WHERE a.id = ?
    LIMIT 1`,
        [id]
    );

    if (rows.length === 0) return null;

    const row = rows[0];
    const permissions = await getPermissionsByRoleId(row.role_id);

    return {
        id: row.id,
        role_id: row.role_id,
        name: row.name,
        email: row.email,
        phone: row.phone,
        profile_image: row.profile_image,
        avatar_url: row.profile_image,
        is_active: Boolean(row.is_active),
        last_login_at: row.last_login_at,
        created_at: row.created_at,
        updated_at: row.updated_at,
        role: {
            id: row.role_id,
            name: row.role_name,
            slug: row.role_slug,
            description: row.role_description,
        },
        permissions: permissions.map((p) => p.slug),
    };
};

/**
 * Updates last login timestamp for an admin
 * @param {number|string} id
 * @returns {Promise<void>}
 */
export const updateAdminLastLogin = async (id) => {
    await pool.query('UPDATE admins SET last_login_at = NOW() WHERE id = ?', [id]);
};

/**
 * Creates a new admin user
 * @param {Object} adminData
 * @returns {Promise<number>} Inserted admin ID
 */
export const createAdmin = async ({ roleId, name, email, password, phone = null, profile_image = null, isActive = true }) => {
    const [result] = await pool.query(
        `INSERT INTO admins (role_id, name, email, password, phone, profile_image, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [roleId, name, email, password, phone, profile_image, isActive ? 1 : 0]
    );
    return result.insertId;
};

/**
 * Retrieves paginated list of admins with optional search
 * @param {Object} options
 * @returns {Promise<{ admins: Array, total: number }>}
 */
export const getAllAdmins = async ({ page = 1, limit = 20, search = '' }) => {
    const offset = (page - 1) * limit;
    const whereClauses = [];
    const params = [];

    if (search) {
        whereClauses.push('(a.name LIKE ? OR a.email LIKE ? OR a.phone LIKE ?)');
        const searchTerm = `%${search}%`;
        params.push(searchTerm, searchTerm, searchTerm);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    // Get total count
    const [countRows] = await pool.query(
        `SELECT COUNT(*) AS total FROM admins a ${whereSql}`,
        params
    );
    const total = countRows[0]?.total || 0;

    // Get paginated rows
    const [rows] = await pool.query(
        `SELECT 
      a.id, 
      a.role_id, 
      a.name, 
      a.email, 
      a.phone, 
      a.profile_image, 
      a.is_active, 
      a.last_login_at, 
      a.created_at, 
      a.updated_at,
      r.name AS role_name,
      r.slug AS role_slug
    FROM admins a
    INNER JOIN roles r ON r.id = a.role_id
    ${whereSql}
    ORDER BY a.id DESC
    LIMIT ? OFFSET ?`,
        [...params, Number(limit), Number(offset)]
    );

    const admins = rows.map((r) => ({
        id: r.id,
        role_id: r.role_id,
        name: r.name,
        email: r.email,
        phone: r.phone,
        profile_image: r.profile_image,
        avatar_url: r.profile_image,
        is_active: Boolean(r.is_active),
        last_login_at: r.last_login_at,
        created_at: r.created_at,
        updated_at: r.updated_at,
        role: {
            id: r.role_id,
            name: r.role_name,
            slug: r.role_slug,
        },
    }));

    return { admins, total };
};

/**
 * Updates an admin user's profile, role, or active status
 * @param {number|string} id
 * @param {Object} updateData
 * @returns {Promise<void>}
 */
export const updateAdmin = async (id, { roleId, name, email, phone, profile_image, isActive, password }) => {
    const updates = [];
    const params = [];

    if (roleId !== undefined) {
        updates.push('role_id = ?');
        params.push(roleId);
    }
    if (name !== undefined) {
        updates.push('name = ?');
        params.push(name);
    }
    if (email !== undefined) {
        updates.push('email = ?');
        params.push(email);
    }
    if (phone !== undefined) {
        updates.push('phone = ?');
        params.push(phone);
    }
    if (profile_image !== undefined) {
        updates.push('profile_image = ?');
        params.push(profile_image);
    }
    if (isActive !== undefined) {
        updates.push('is_active = ?');
        params.push(isActive ? 1 : 0);
    }
    if (password !== undefined) {
        updates.push('password = ?');
        params.push(password);
    }

    if (updates.length === 0) return;

    params.push(id);
    await pool.query(`UPDATE admins SET ${updates.join(', ')} WHERE id = ?`, params);
};

/**
 * Deletes an admin user
 * @param {number|string} id
 * @returns {Promise<void>}
 */
export const deleteAdmin = async (id) => {
    await pool.query('DELETE FROM admins WHERE id = ?', [id]);
};
