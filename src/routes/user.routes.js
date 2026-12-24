import express from 'express';
import {
    getUsers,
    getUserById,
    warnUser,
    suspendUser,
    getSuspensionReasons,
    reinstateUser,
    getReinstateRequests,
    reviewReinstateRequest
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
 * Static routes MUST come BEFORE '/:id'
 */
router.get('/suspension-reasons', requirePermission('user.view'), getSuspensionReasons);
router.get('/reinstate-requests', requirePermission('user.view'), getReinstateRequests);
router.post('/reinstate-requests/:requestId/review', requirePermission(['user.delete', 'user.reinstate']), reviewReinstateRequest);

/**
 * Dynamic ':id' routes
 */
router.get('/:id', requirePermission('user.view'), getUserById);
router.post('/:id/warnings', requirePermission('user.update'), warnUser);
router.post('/:id/suspend-user', requirePermission('user.delete'), suspendUser);
router.delete('/:id/reinstate-user', requirePermission(['user.delete', 'user.reinstate']), reinstateUser);

export default router;