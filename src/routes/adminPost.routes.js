import express from 'express';
import { authenticateAdmin } from '../middleware/auth.middleware.js';
import {
    getAdminPosts,
    getAdminPostById,
    removeAdminPost,
    dismissPostReports,
} from '../controllers/adminPost.controller.js';

const router = express.Router();

router.use(authenticateAdmin);

router.get('/', getAdminPosts);
router.get('/:id', getAdminPostById);
router.delete('/:id', removeAdminPost);
router.post('/:id/dismiss-reports', dismissPostReports);

export default router;
