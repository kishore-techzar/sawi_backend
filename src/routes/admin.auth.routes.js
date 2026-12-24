import express from 'express';
import {
  login,
  getMe,
  logout,
  refresh,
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

router.post('/login', validate(adminLoginSchema), login);

router.get('/me', authenticateAdmin, getMe);

router.post('/logout', authenticateAdmin, logout);

router.post('/refresh', authenticateAdmin, refresh);

router.put('/profile', authenticateAdmin, validate(updateProfileSchema), updateProfile);

router.post('/profile/avatar', authenticateAdmin, uploadAvatar, uploadAvatarController);

router.put('/change-password', authenticateAdmin, validate(changePasswordSchema), changePassword);

router.get('/admins', authenticateAdmin, requirePermission('admin.view'), validate(adminQuerySchema),
  getAdmins
);

router.post('/admins', authenticateAdmin, requirePermission('admin.create'), validate(createAdminSchema), createAdmin
);

router.get('/admins/:id', authenticateAdmin, requirePermission('admin.view'), validate(adminParamSchema), getAdminById);

router.put('/admins/:id', authenticateAdmin, requirePermission('admin.update'), validate(updateAdminSchema), updateAdmin);

router.delete('/admins/:id', authenticateAdmin, requirePermission('admin.delete'), validate(adminParamSchema), deleteAdmin
);

router.get('/login-history', authenticateAdmin, getLoginHistory);
router.delete('/login-history', authenticateAdmin, bulkDeleteLoginHistoryEntries);
router.delete('/login-history/:id', authenticateAdmin, deleteLoginHistoryEntry);

export default router;
