import { profileService } from '../services/profile.service.js';
import { sendSuccess } from '../utils/response.js';

export const createProfileController = () => {
    return {
        /**
         * POST /api/v1/me/avatar
         * Upload and optimize user avatar
         */
        uploadAvatar: async (req, res, next) => {
            try {
                const file = req.file;
                const result = await profileService.uploadAvatar(req.user.id, file?.buffer);
                return sendSuccess(res, result, 'Avatar uploaded successfully', 200);
            } catch (err) {
                next(err);
            }
        },

        /**
         * GET /api/v1/me/profile or /api/v1/me
         * Get authenticated user's profile
         */
        getProfile: async (req, res, next) => {
            try {
                const data = await profileService.getProfile(req.user.id);
                return sendSuccess(res, data, 'Profile retrieved successfully', 200);
            } catch (err) {
                next(err);
            }
        },

        /**
         * POST /api/v1/me/profile
         * Create initial profile (Step 3 completion, UAE 18+ check enforced)
         */
        createProfile: async (req, res, next) => {
            try {
                const data = await profileService.createProfile(req.user.id, req.body);
                return sendSuccess(res, data, 'Profile created successfully', 201);
            } catch (err) {
                next(err);
            }
        },

        /**
         * PATCH /api/v1/me/profile
         * Edit user profile (DOB cannot be changed)
         */
        updateProfile: async (req, res, next) => {
            try {
                const data = await profileService.updateProfile(req.user.id, req.body);
                return sendSuccess(res, data, 'Profile updated successfully', 200);
            } catch (err) {
                next(err);
            }
        },

        /**
         * GET /api/v1/users/:id/profile
         * Public profile for "View Profile" action in chat
         */
        getPublicProfile: async (req, res, next) => {
            try {
                const data = await profileService.getPublicProfile(req.user.id, req.params.id);
                return sendSuccess(res, data, 'Public profile retrieved successfully', 200);
            } catch (err) {
                next(err);
            }
        },
    };
};