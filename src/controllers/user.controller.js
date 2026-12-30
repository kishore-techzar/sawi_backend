import { sendSuccess } from '../utils/response.js';
import { AppError } from '../utils/AppError.js';
import {
    listUsersModel,
    getUserCompleteDetailsModel,
    addUserWarningModel,
    suspendUserModel,
    reinstateUserModel,
    listReinstateRequestsModel,
    reviewReinstateRequestModel
} from '../models/user.model.js';
import { sendAccountSuspendedEmail } from '../services/email.service.js';
import { disconnectUser } from '../realtime/emitter.js';

/**
 * GET /api/v1/admin/users
 * List & search users
 */
export const getUsers = async (req, res, next) => {
    try {
        const { search, status, auth_provider, sort_by, sort_order } = req.query;
        const { page, limit } = req.pagination;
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

export const SUSPENSION_REASONS = [
    'Spam or scam activity',
    'Fraudulent or misleading listings',
    'Fake or duplicate account',
    'Harassment or abusive behaviour',
    'Prohibited or illegal items',
    'Misuse of the platform',
    'Repeated violation of community guidelines',
    'Impersonation or identity misuse',
    'Other',
];

/**
 * GET /api/v1/admin/users/suspension-reasons
 * Returns standard predefined suspension reasons for Admin UI dropdown
 */
export const getSuspensionReasons = async (_req, res, next) => {
    try {
        return sendSuccess(
            res,
            { reasons: SUSPENSION_REASONS },
            'Suspension reasons retrieved successfully',
            200
        );
    } catch (error) {
        next(error);
    }
};

export const suspendUser = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { reason, customReason } = req.body || {};

        if (!reason || typeof reason !== 'string' || !reason.trim()) {
            throw new AppError(400, 'REASON_REQUIRED', 'Suspension reason is required');
        }

        let finalReason = reason.trim();

        if (finalReason.toLowerCase() === 'other') {
            if (!customReason || typeof customReason !== 'string' || !customReason.trim()) {
                throw new AppError(
                    400,
                    'CUSTOM_REASON_REQUIRED',
                    'Please provide a custom reason when "Other" is selected'
                );
            }
            finalReason = customReason.trim();
        }

        const user = await getUserCompleteDetailsModel(id);
        if (!user) {
            throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
        }

        if (user.status === 'suspended') {
            throw new AppError(400, 'ALREADY_SUSPENDED', 'User is already suspended');
        }

        await suspendUserModel(id, req.admin.id, finalReason);

        // Kick any live socket connections immediately (token_version is already bumped,
        // so reconnects with the old token will also be rejected).
        const disconnectedSockets = disconnectUser(id);

        const email = user.email;
        if (email) {
            try {
                await sendAccountSuspendedEmail({
                    to: email,
                    userName: user.name,
                    reason: finalReason,
                });
            } catch (error) {
                console.log(error);
            }
        }

        return sendSuccess(
            res,
            {
                userId: Number(id),
                status: 'suspended',
                reason: finalReason,
                disconnected_sockets: disconnectedSockets,
            },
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

// Admin Flow for reinstate
export const getReinstateRequests = async (req, res, next) => {
    try {
        const { status = 'pending' } = req.query;
        const { page, limit } = req.pagination;
        const result = await listReinstateRequestsModel({ status, page, limit });
        return sendSuccess(res, result, 'Reinstatement requests retrieved successfully', 200);
    } catch (error) {
        next(error);
    }
};

export const reviewReinstateRequest = async (req, res, next) => {
    try {
        const { requestId } = req.params;
        const { action, adminNote } = req.body || {};

        if (!['approve', 'reject'].includes(action)) {
            throw new AppError(400, 'INVALID_ACTION', 'Action must be either "approve" or "reject"');
        }

        const result = await reviewReinstateRequestModel({
            requestId,
            action,
            adminId: req.admin.id,
            adminNote: adminNote?.trim() || null,
        });

        if (result.error) {
            throw new AppError(result.error === 'NOT_FOUND' ? 404 : 400, result.error, result.message);
        }

        return sendSuccess(
            res,
            result,
            action === 'approve'
                ? 'Reinstatement approved and user account activated'
                : 'Reinstatement request rejected',
            200
        );
    } catch (error) {
        next(error);
    }
};