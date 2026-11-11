import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import config from '../config/environment.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/response.js';
import { findAdminByEmail, updateAdminLastLogin } from '../models/admin.model.js';

/**
 * Admin Login Controller
 * POST /api/v1/admin/auth/login
 */
export const login = async (req, res, next) => {
    try {
        const { email, password } = req.body;

        const admin = await findAdminByEmail(email);
        if (!admin) {
            throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
        }

        if (!admin.is_active) {
            throw new AppError(
                403,
                'ACCOUNT_INACTIVE',
                'Your admin account has been deactivated. Please contact the administrator.'
            );
        }

        const isPasswordValid = await bcrypt.compare(password, admin.password);
        if (!isPasswordValid) {
            throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
        }

        await updateAdminLastLogin(admin.id);

        const token = jwt.sign(
            {
                id: admin.id,
                email: admin.email,
                roleId: admin.role_id,
                roleSlug: admin.role.slug,
                name: admin.name,
            },
            config.jwt.accessSecret,
            { expiresIn: config.jwt.expiresIn }
        );

        // 6. Return sanitized admin profile and access token
        const adminProfile = {
            id: admin.id,
            name: admin.name,
            email: admin.email,
            phone: admin.phone,
            role: admin.role,
            permissions: admin.permissions,
            lastLoginAt: new Date().toISOString(),
        };

        return sendSuccess(
            res,
            {
                token,
                admin: adminProfile,
            },
            'Admin logged in successfully',
            200
        );
    } catch (error) {
        next(error);
    }
};

/**
 * Get Current Authenticated Admin Profile
 * GET /api/v1/admin/auth/me
 */
export const getMe = async (req, res, next) => {
    try {
        return sendSuccess(
            res,
            {
                admin: req.admin,
            },
            'Admin profile retrieved successfully',
            200
        );
    } catch (error) {
        next(error);
    }
};

/**
 * Admin Logout Controller
 * POST /api/v1/admin/auth/logout
 */
export const logout = async (req, res, next) => {
    try {
        return sendSuccess(res, null, 'Logged out successfully', 200);
    } catch (error) {
        next(error);
    }
};
