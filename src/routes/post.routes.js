import express from 'express';
import { uploadPostMedia } from '../middlewares/upload.middleware.js';
import { createPost } from '../controllers/post.controller.js';
import { authenticateUser } from '../middleware/auth.middleware.js';

const router = express.Router();

/**
 * @route   POST /api/v1/posts
 * @desc    Create a new marketplace listing post with up to 15 images & 1 video
 * @access  Private (Authenticated User)
 */
router.post(
    '/',
    authenticateUser,
    uploadPostMedia, // Handles multipart/form-data for 'images' (max 15) and 'video' (max 1)
    createPost
);

export default router;