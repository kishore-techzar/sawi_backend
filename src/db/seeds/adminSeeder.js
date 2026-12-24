import { fileURLToPath } from 'url';
import bcrypt from 'bcrypt';
import pool from '../../config/database.js';
import config from '../../config/environment.js';

const __filename = fileURLToPath(import.meta.url);

const ROLES = [
  {
    name: 'Super Admin',
    slug: 'super_admin',
    description: 'Full unrestricted system access across all marketplace modules',
  },
  {
    name: 'Admin',
    slug: 'admin',
    description: 'Standard administration access for managing users, listings, and orders',
  },
  {
    name: 'Operations Manager',
    slug: 'operations_manager',
    description: 'Operations access for moderation, dispute handling, and order verification',
  },
];

const PERMISSIONS = [
  // Admin module
  { name: 'View Admins', slug: 'admin.view', module: 'admins', description: 'View admin accounts' },
  { name: 'Create Admins', slug: 'admin.create', module: 'admins', description: 'Create new admin accounts' },
  { name: 'Update Admins', slug: 'admin.update', module: 'admins', description: 'Update admin accounts' },
  { name: 'Delete Admins', slug: 'admin.delete', module: 'admins', description: 'Deactivate or delete admin accounts' },

  // Role module
  { name: 'View Roles', slug: 'role.view', module: 'roles', description: 'View roles and permissions' },
  { name: 'Create Roles', slug: 'role.create', module: 'roles', description: 'Create custom roles' },
  { name: 'Update Roles', slug: 'role.update', module: 'roles', description: 'Update roles and permission mappings' },
  { name: 'Delete Roles', slug: 'role.delete', module: 'roles', description: 'Delete custom roles' },

  // User module
  { name: 'View Users', slug: 'user.view', module: 'users', description: 'View marketplace users' },
  { name: 'Update Users', slug: 'user.update', module: 'users', description: 'Update user profiles and statuses' },
  { name: 'Delete Users', slug: 'user.delete', module: 'users', description: 'Suspend or delete marketplace users' },
  { name: 'Reinstate Users', slug: 'user.reinstate', module: 'users', description: 'Reinstate suspended marketplace user accounts' },

  // Support Tickets module
  { name: 'View Support Tickets', slug: 'support_ticket.view', module: 'support_tickets', description: 'View support tickets raised by suspended users' },
  { name: 'Manage Support Tickets', slug: 'support_ticket.manage', module: 'support_tickets', description: 'Update ticket status, add handling notes, record resolutions and close tickets' },

  // Category module
  { name: 'View Categories', slug: 'category.view', module: 'categories', description: 'View marketplace categories and subcategories' },
  { name: 'Create Categories', slug: 'category.create', module: 'categories', description: 'Add categories and subcategories' },
  { name: 'Update Categories', slug: 'category.update', module: 'categories', description: 'Update and hide/unhide categories' },
  { name: 'Delete Categories', slug: 'category.delete', module: 'categories', description: 'Delete subcategories' },

  // Settings module
  // { name: 'View Settings', slug: 'settings.view', module: 'settings', description: 'View platform configuration' },
  // { name: 'Update Settings', slug: 'settings.update', module: 'settings', description: 'Update platform configuration' },
];

/**
 * Seeds roles, permissions, role-permission links, and default super admin user
 */
export const seedAdminRBAC = async () => {
  // 1. Seed Roles
  const roleMap = new Map();
  for (const role of ROLES) {
    const [existing] = await pool.query('SELECT id FROM roles WHERE slug = ? LIMIT 1', [role.slug]);
    let roleId;
    if (existing.length > 0) {
      roleId = existing[0].id;
    } else {
      const [res] = await pool.query(
        'INSERT INTO roles (name, slug, description) VALUES (?, ?, ?)',
        [role.name, role.slug, role.description]
      );
      roleId = res.insertId;
    }
    roleMap.set(role.slug, roleId);
  }

  // 2. Seed Permissions
  const permissionMap = new Map();
  for (const perm of PERMISSIONS) {
    const [existing] = await pool.query('SELECT id FROM permissions WHERE slug = ? LIMIT 1', [perm.slug]);
    let permId;
    if (existing.length > 0) {
      permId = existing[0].id;
    } else {
      const [res] = await pool.query(
        'INSERT INTO permissions (name, slug, module, description) VALUES (?, ?, ?, ?)',
        [perm.name, perm.slug, perm.module, perm.description]
      );
      permId = res.insertId;
    }
    permissionMap.set(perm.slug, permId);
  }

  // 3. Assign Permissions to Roles
  // Super Admin receives all permissions
  const superAdminRoleId = roleMap.get('super_admin');
  for (const permId of permissionMap.values()) {
    await pool.query(
      'INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)',
      [superAdminRoleId, permId]
    );
  }

  // Admin receives standard operational and view permissions
  const adminRoleId = roleMap.get('admin');
  const adminPermSlugs = [
    'admin.view',
    'role.view',
    'user.view',
    'user.update',
    'support_ticket.view',
    'support_ticket.manage',
    'settings.view',
  ];
  for (const slug of adminPermSlugs) {
    const permId = permissionMap.get(slug);
    if (permId) {
      await pool.query(
        'INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)',
        [adminRoleId, permId]
      );
    }
  }

  // Operations Manager receives appeal / moderation permissions
  const operationsRoleId = roleMap.get('operations_manager');
  const operationsPermSlugs = [
    'user.view',
    'support_ticket.view',
    'support_ticket.manage',
    'user.reinstate',
  ];
  for (const slug of operationsPermSlugs) {
    const permId = permissionMap.get(slug);
    if (permId) {
      await pool.query(
        'INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)',
        [operationsRoleId, permId]
      );
    }
  }

  // 4. Seed Super Admin User
  const [existingSuperAdmin] = await pool.query(
    'SELECT id FROM admins WHERE email = ? LIMIT 1',
    [config.superAdmin.email]
  );

  if (existingSuperAdmin.length === 0) {
    const hashedPassword = await bcrypt.hash(config.superAdmin.password, 10);
    await pool.query(
      `INSERT INTO admins (role_id, name, email, password, is_active)
       VALUES (?, ?, ?, ?, 1)`,
      [superAdminRoleId, config.superAdmin.name, config.superAdmin.email, hashedPassword]
    );
    console.log(`[Seeder] ✅ Super Admin created: ${config.superAdmin.email}`);
  } else {
    // Ensure existing super admin has correct super_admin role_id
    await pool.query('UPDATE admins SET role_id = ? WHERE email = ?', [
      superAdminRoleId,
      config.superAdmin.email,
    ]);
  }
};

// Allow direct CLI execution: `node src/db/seeds/adminSeeder.js`
if (process.argv[1] === __filename) {
  seedAdminRBAC()
    .then(() => {
      console.log('✅ Admin RBAC Seeder completed successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('❌ Seeder error:', err.message);
      process.exit(1);
    });
}

