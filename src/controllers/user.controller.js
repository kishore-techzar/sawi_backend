import { sendSuccess } from '../utils/response.js';
import { AppError } from '../utils/AppError.js';
import {
    listUsersModel,
    getUserCompleteDetailsModel,
    addUserWarningModel,
    suspendUserModel,
    reinstateUserModel
} from '../models/user.model.js';

/**
 * GET /api/v1/admin/users
 * List & search users
 */
export const getUsers = async (req, res, next) => {
    try {
        const { search, status, auth_provider, page, limit, sort_by, sort_order } = req.query;
        const result = await listUsersModel({
            search,
            status,
            auth_provider,
            page,
            limit,
            sortBy: sort_by,
            sortOrder: sort_order,
        });
        return sendSuccess(res, result, 'Users retrieved successfully', 200);
    } catch (error) {
        next(error);
    }
};

/**
 * GET /api/v1/admin/users/:id
 * Get single user complete details
 */
export const getUserById = async (req, res, next) => {
    try {
        const { id } = req.params;
        const user = await getUserCompleteDetailsModel(id);
        if (!user) {
            throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
        }
        return sendSuccess(res, user, 'User details retrieved successfully', 200);
    } catch (error) {
        next(error);
    }
};

/**
 * POST /api/v1/admin/users/:id/warnings
 * Send / record formal warning for user
 */
export const warnUser = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { reason } = req.body;

        if (!reason || !reason.trim()) {
            throw new AppError(400, 'REASON_REQUIRED', 'Warning reason is required');
        }

        const user = await getUserCompleteDetailsModel(id);
        if (!user) {
            throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
        }

        const warningId = await addUserWarningModel(id, req.admin.id, reason.trim());

        return sendSuccess(
            res,
            { warningId, userId: Number(id), reason: reason.trim() },
            'Warning recorded successfully',
            201
        );
    } catch (error) {
        next(error);
    }
};

/**
 * POST /api/v1/admin/users/:id/suspension
 * Suspend user with reason and increment token_version for instant logout
 */
export const suspendUser = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { reason } = req.body;

        if (!reason || !reason.trim()) {
            throw new AppError(400, 'REASON_REQUIRED', 'Suspension reason is required');
        }

        const user = await getUserCompleteDetailsModel(id);
        if (!user) {
            throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
        }

        if (user.status === 'suspended') {
            throw new AppError(400, 'ALREADY_SUSPENDED', 'User is already suspended');
        }

        await suspendUserModel(id, req.admin.id, reason.trim());

        return sendSuccess(
            res,
            { userId: Number(id), status: 'suspended', reason: reason.trim() },
            'User suspended successfully and all active sessions invalidated',
            200
        );
    } catch (error) {
        next(error);
    }
};

/**
 * DELETE /api/v1/admin/users/:id/suspension
 * Reinstate (un-suspend) user
 */
export const reinstateUser = async (req, res, next) => {
    try {
        const { id } = req.params;
        const user = await getUserCompleteDetailsModel(id);
        if (!user) {
            throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
        }

        if (user.status !== 'suspended') {
            throw new AppError(400, 'NOT_SUSPENDED', 'User is not currently suspended');
        }

        await reinstateUserModel(id);

        return sendSuccess(
            res,
            { userId: Number(id), status: 'active' },
            'User reinstated successfully',
            200
        );
    } catch (error) {
        next(error);
    }
};
