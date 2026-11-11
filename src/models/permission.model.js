import pool from '../config/database.js';

/**
 * Retrieves all permissions from the database
 * @returns {Promise<Array>}
 */
export const getAllPermissions = async () => {
    const [rows] = await pool.query(
        'SELECT id, name, slug, module, description, created_at FROM permissions ORDER BY module ASC, name ASC'
    );
    return rows;
};

/**
 * Retrieves all permissions grouped by module
 * @returns {Promise<Object>}
 */
export const getPermissionsGroupedByModule = async () => {
    const permissions = await getAllPermissions();
    const grouped = {};
    for (const perm of permissions) {
        if (!grouped[perm.module]) {
            grouped[perm.module] = [];
        }
        grouped[perm.module].push(perm);
    }
    return grouped;
};

/**
 * Retrieves permissions assigned to a specific role
 * @param {number} roleId
 * @returns {Promise<Array>}
 */
export const getPermissionsByRoleId = async (roleId) => {
    const [rows] = await pool.query(
        `SELECT p.id, p.name, p.slug, p.module, p.description
     FROM permissions p
     INNER JOIN role_permissions rp ON p.id = rp.permission_id
     WHERE rp.role_id = ?
     ORDER BY p.module ASC, p.name ASC`,
        [roleId]
    );
    return rows;
};

/**
 * Retrieves permission slugs assigned to an admin based on their role
 * @param {number} adminId
 * @returns {Promise<Array<string>>}
 */
export const getPermissionsByAdminId = async (adminId) => {
    const [rows] = await pool.query(
        `SELECT p.slug
     FROM permissions p
     INNER JOIN role_permissions rp ON p.id = rp.permission_id
     INNER JOIN admins a ON a.role_id = rp.role_id
     WHERE a.id = ?`,
        [adminId]
    );
    return rows.map((r) => r.slug);
};

