import express from 'express';
import {
  getRoles,
  getRoleById,
  createRole,
  updateRole,
  deleteRole,
  getAllPermissions,
} from '../controllers/role.controller.js';
import { authenticateAdmin } from '../middleware/auth.middleware.js';
import { requirePermission } from '../middleware/requirePermission.js';
import { validate } from '../middleware/validate.js';
import {
  createRoleSchema,
  roleParamSchema,
  updateRoleSchema,
} from '../validators/role.validator.js';

const router = express.Router();

/**
 * @route   GET /api/v1/roles/permissions
 * @desc    Get all available permissions grouped by module
 * @access  Private (Permission: role.view)
 */
router.get(
  '/permissions',
  authenticateAdmin,
  requirePermission('role.view'),
  getAllPermissions
);

/**
 * @route   GET /api/v1/roles
 * @desc    List all system and custom roles
 * @access  Private (Permission: role.view)
 */
router.get(
  '/',
  authenticateAdmin,
  requirePermission('role.view'),
  getRoles
);

/**
 * @route   POST /api/v1/roles
 * @desc    Create a new custom role with permissions
 * @access  Private (Permission: role.create)
 */
router.post(
  '/',
  authenticateAdmin,
  requirePermission('role.create'),
  validate(createRoleSchema),
  createRole
);

/**
 * @route   GET /api/v1/roles/:id
 * @desc    Fetch role details by ID
 * @access  Private (Permission: role.view)
 */
router.get(
  '/:id',
  authenticateAdmin,
  requirePermission('role.view'),
  validate(roleParamSchema),
  getRoleById
);

/**
 * @route   PUT /api/v1/roles/:id
 * @desc    Update role information and permission links
 * @access  Private (Permission: role.update)
 */
router.put(
  '/:id',
  authenticateAdmin,
  requirePermission('role.update'),
  validate(updateRoleSchema),
  updateRole
);

/**
 * @route   DELETE /api/v1/roles/:id
 * @desc    Delete custom role
 * @access  Private (Permission: role.delete)
 */
router.delete(
  '/:id',
  authenticateAdmin,
  requirePermission('role.delete'),
  validate(roleParamSchema),
  deleteRole
);

export default router;
