import pool from '../config/database.js';
import { getPermissionsByRoleId } from './permission.model.js';

/**
 * Retrieves all roles with their permission counts
 * @returns {Promise<Array>}
 */
export const getAllRoles = async () => {
    const [roles] = await pool.query(`
    SELECT 
      r.id, 
      r.name, 
      r.slug, 
      r.description, 
      r.created_at, 
      r.updated_at,
      COUNT(DISTINCT a.id) AS admin_count,
      COUNT(DISTINCT rp.permission_id) AS permission_count
    FROM roles r
    LEFT JOIN admins a ON a.role_id = r.id
    LEFT JOIN role_permissions rp ON rp.role_id = r.id
    GROUP BY r.id
    ORDER BY r.id ASC
  `);

    return roles;
};

/**
 * Finds a single role by ID and includes full list of assigned permissions
 * @param {number} id
 * @returns {Promise<Object|null>}
 */
export const findRoleById = async (id) => {
    const [rows] = await pool.query(
        'SELECT id, name, slug, description, created_at, updated_at FROM roles WHERE id = ? LIMIT 1',
        [id]
    );

    if (rows.length === 0) return null;

    const role = rows[0];
    role.permissions = await getPermissionsByRoleId(role.id);
    return role;
};

/**
 * Finds a role by slug
 * @param {string} slug
 * @returns {Promise<Object|null>}
 */
export const findRoleBySlug = async (slug) => {
    const [rows] = await pool.query(
        'SELECT id, name, slug, description, created_at, updated_at FROM roles WHERE slug = ? LIMIT 1',
        [slug]
    );
    return rows[0] || null;
};

/**
 * Creates a new role and optionally associates permissions
 * @param {Object} roleData
 * @returns {Promise<number>} Inserted role ID
 */
export const createRole = async ({ name, slug, description, permissionIds = [] }) => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const [result] = await connection.query(
            'INSERT INTO roles (name, slug, description) VALUES (?, ?, ?)',
            [name, slug, description || null]
        );
        const roleId = result.insertId;

        if (Array.isArray(permissionIds) && permissionIds.length > 0) {
            const values = permissionIds.map((pId) => [roleId, pId]);
            await connection.query(
                'INSERT INTO role_permissions (role_id, permission_id) VALUES ?',
                [values]
            );
        }

        await connection.commit();
        return roleId;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

/**
 * Updates a role's name/description and synchronizes its permissions
 * @param {number} id
 * @param {Object} updateData
 * @returns {Promise<void>}
 */
export const updateRole = async (id, { name, description, permissionIds }) => {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const updates = [];
        const params = [];
        if (name !== undefined) {
            updates.push('name = ?');
            params.push(name);
        }
        if (description !== undefined) {
            updates.push('description = ?');
            params.push(description);
        }

        if (updates.length > 0) {
            params.push(id);
            await connection.query(`UPDATE roles SET ${updates.join(', ')} WHERE id = ?`, params);
        }

        if (Array.isArray(permissionIds)) {
            // Remove old mappings and insert new ones
            await connection.query('DELETE FROM role_permissions WHERE role_id = ?', [id]);
            if (permissionIds.length > 0) {
                const values = permissionIds.map((pId) => [id, pId]);
                await connection.query(
                    'INSERT INTO role_permissions (role_id, permission_id) VALUES ?',
                    [values]
                );
            }
        }

        await connection.commit();
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
};

/**
 * Deletes a custom role if no admins are currently assigned to it
 * @param {number} id
 * @returns {Promise<void>}
 */
export const deleteRole = async (id) => {
    await pool.query('DELETE FROM roles WHERE id = ?', [id]);
};

