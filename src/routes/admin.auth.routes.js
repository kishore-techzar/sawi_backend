import express from 'express';
import {
  login,
  getMe,
  logout,
  updateProfile,
  uploadAvatarController,
  changePassword,
  getLoginHistory,
  deleteLoginHistoryEntry,
  bulkDeleteLoginHistoryEntries
} from '../controllers/admin.auth.controller.js';
import {
  getAdmins,
  getAdminById,
  createAdmin,
  updateAdmin,
  deleteAdmin,
} from '../controllers/admin.controller.js';
import { authenticateAdmin } from '../middleware/auth.middleware.js';
import { requirePermission } from '../middleware/requirePermission.js';
import { uploadAvatar } from '../middleware/upload.middleware.js';
import { validate } from '../middleware/validate.js';

import {
  adminLoginSchema,
  adminParamSchema,
  adminQuerySchema,
  createAdminSchema,
  updateAdminSchema,
  updateProfileSchema,
  changePasswordSchema
} from '../validators/admin.validator.js';

const router = express.Router();

// =============================================================================
// Public Authentication Routes
// =============================================================================

/**
 * @route   POST /api/v1/admin/auth/login
 * @desc    Authenticate admin credentials & issue JWT
 * @access  Public
 */
router.post('/login', validate(adminLoginSchema), login);

// =============================================================================
// Authenticated Session / Profile Routes
// =============================================================================

/**
 * @route   GET /api/v1/admin/auth/me
 * @desc    Fetch current authenticated admin session & permissions
 * @access  Private (Admin)
 */
router.get('/me', authenticateAdmin, getMe);

/**
 * @route   POST /api/v1/admin/auth/logout
 * @desc    Clear client authentication session
 * @access  Private (Admin)
 */
router.post('/logout', authenticateAdmin, logout);

/**
 * @route   PUT /api/v1/admin/auth/profile
 * @desc    Update logged-in admin's profile name, phone number, and profile image
 * @access  Private (Admin)
 */
router.put('/profile', authenticateAdmin, validate(updateProfileSchema), updateProfile);

/**
 * @route   POST /api/v1/admin/auth/profile/avatar
 * @desc    Upload avatar image file directly and update admin profile
 * @access  Private (Admin)
 */
router.post('/profile/avatar', authenticateAdmin, uploadAvatar, uploadAvatarController);

/**
 * @route   PUT /api/v1/admin/auth/change-password
 * @desc    Update logged-in admin's password securely
 * @access  Private (Admin)
 */
router.put('/change-password', authenticateAdmin, validate(changePasswordSchema), changePassword);

// =============================================================================
// Admin Account Management (RBAC Protected)
// =============================================================================

/**
 * @route   GET /api/v1/admin/auth/admins
 * @desc    Paginated admin list with search
 * @access  Private (Permission: admin.view)
 */
router.get(
  '/admins',
  authenticateAdmin,
  requirePermission('admin.view'),
  validate(adminQuerySchema),
  getAdmins
);

/**
 * @route   POST /api/v1/admin/auth/admins
 * @desc    Create new admin user
 * @access  Private (Permission: admin.create)
 */
router.post(
  '/admins',
  authenticateAdmin,
  requirePermission('admin.create'),
  validate(createAdminSchema),
  createAdmin
);

/**
 * @route   GET /api/v1/admin/auth/admins/:id
 * @desc    Get admin details by ID
 * @access  Private (Permission: admin.view)
 */
router.get(
  '/admins/:id',
  authenticateAdmin,
  requirePermission('admin.view'),
  validate(adminParamSchema),
  getAdminById
);

/**
 * @route   PUT /api/v1/admin/auth/admins/:id
 * @desc    Update admin user details
 * @access  Private (Permission: admin.update)
 */
router.put(
  '/admins/:id',
  authenticateAdmin,
  requirePermission('admin.update'),
  validate(updateAdminSchema),
  updateAdmin
);

/**
 * @route   DELETE /api/v1/admin/auth/admins/:id
 * @desc    Delete admin account
 * @access  Private (Permission: admin.delete)
 */
router.delete(
  '/admins/:id',
  authenticateAdmin,
  requirePermission('admin.delete'),
  validate(adminParamSchema),
  deleteAdmin
);

router.get('/login-history', authenticateAdmin, getLoginHistory);
router.delete('/login-history', authenticateAdmin, bulkDeleteLoginHistoryEntries);
router.delete('/login-history/:id', authenticateAdmin, deleteLoginHistoryEntry);

export default router;
