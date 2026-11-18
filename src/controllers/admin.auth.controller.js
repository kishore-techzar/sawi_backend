import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import config from '../config/environment.js';
import pool from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/response.js';
import { findAdminByEmail, updateAdminLastLogin, findAdminById } from '../models/admin.model.js';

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


export const updateProfile = async (req, res, next) => {
    try {
        const adminId = req.admin.id; // Extracted securely from authenticateAdmin middleware session
        const { name, phone } = req.body;

        const updateFields = [];
        const queryParams = [];

        if (name !== undefined) {
            updateFields.push('name = ?');
            queryParams.push(name);
        }
        if (phone !== undefined) {
            updateFields.push('phone = ?');
            queryParams.push(phone);
        }

        if (updateFields.length === 0) {
            throw new AppError(400, 'NO_FIELDS', 'No fields provided for update');
        }

        queryParams.push(adminId);
        await pool.query(
            `UPDATE admins SET ${updateFields.join(', ')}, updated_at = NOW() WHERE id = ?`,
            queryParams
        );

        // Fetch refreshed admin profile
        const updatedAdmin = await findAdminById(adminId);

        return sendSuccess(
            res,
            { admin: updatedAdmin },
            'Profile updated successfully',
            200
        );
    } catch (error) {
        next(error);
    }
};

/**
 * Change Logged-in Admin Password
 * PUT /api/v1/admin/auth/change-password
 */
export const changePassword = async (req, res, next) => {
    try {
        const adminId = req.admin.id;
        const { currentPassword, newPassword } = req.body;

        // Fetch admin including password hash from database
        const [rows] = await pool.query(`SELECT password FROM admins WHERE id = ?`, [adminId]);
        if (rows.length === 0) {
            throw new AppError(404, 'NOT_FOUND', 'Admin account not found');
        }

        const admin = rows[0];

        // Verify current password matches database hash
        const isPasswordValid = await bcrypt.compare(currentPassword, admin.password);
        if (!isPasswordValid) {
            throw new AppError(401, 'INVALID_PASSWORD', 'Incorrect current password provided');
        }

        // Hash new password and update
        const hashedNewPassword = await bcrypt.hash(newPassword, 10);
        await pool.query(`UPDATE admins SET password = ?, updated_at = NOW() WHERE id = ?`, [hashedNewPassword, adminId]);

        return sendSuccess(
            res,
            null,
            'Password updated successfully. Please use your new password next time you log in.',
            200
        );
    } catch (error) {
        next(error);
    }
};