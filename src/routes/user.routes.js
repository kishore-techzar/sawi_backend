import express from 'express';
import {
    getUsers,
    getUserById,
    warnUser,
    suspendUser,
    getSuspensionReasons,
    reinstateUser
} from '../controllers/user.controller.js';
import { authenticateAdmin } from '../middleware/auth.middleware.js';
import { requirePermission } from '../middleware/requirePermission.js';

const router = express.Router();

/**
 * All admin user management endpoints require authenticateAdmin
 */
router.use(authenticateAdmin);

/**
 * @route   GET /api/v1/admin/users
 * @desc    List & search users
 * @access  Private (Permission: user.view)
 */
router.get('/', requirePermission('user.view'), getUsers);

/**
 * @route   POST /api/v1/admin/users/:id/warnings
 * @desc    Send / record user warning
 * @access  Private (Permission: user.update)
 */
router.post('/:id/warnings', requirePermission('user.update'), warnUser);

/**ok d
 * @route   POST /api/v1/admin/users/:id/suspension
 * @desc    Suspend user with reason (instantly invalidates JWT sessions)
 * @access  Private (Permission: user.delete)
 */

router.get('/suspension-reasons', requirePermission('user.view'), getSuspensionReasons);

/**
 * @route   GET /api/v1/admin/users/:id
 * @desc    Get user complete details
 * @access  Private (Permission: user.view)
 */
router.get('/:id', requirePermission('user.view'), getUserById);

router.post('/:id/suspend-user', requirePermission('user.delete'), suspendUser);

/**
 * @route   DELETE /api/v1/admin/users/:id/suspension
 * @desc    Reinstate (un-suspend) user
 * @access  Private (Permission: user.delete)
 */
router.delete('/:id/reinstate-user', requirePermission('user.delete'), reinstateUser);

export default router;
