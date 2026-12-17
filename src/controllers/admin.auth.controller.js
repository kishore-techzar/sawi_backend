import path from 'path';
import fs from 'fs';
import sharp from 'sharp';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import config from '../config/environment.js';
import pool from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/response.js';
import { findAdminByEmail, updateAdminLastLogin, findAdminById } from '../models/admin.model.js';
import { createAdminLoginHistory, getAdminLoginHistoryByAdminId, deleteAdminLoginHistoryById, deleteAdminLoginHistoryByIds } from '../models/adminLoginHistory.model.js';

const getClientMeta = (req) => {
    const forwarded = req.headers['x-forwarded-for'];
    let ipAddress = Array.isArray(forwarded)
        ? forwarded[0]
        : typeof forwarded === 'string'
            ? forwarded.split(',')[0].trim()
            : req.ip || req.socket?.remoteAddress || null;

    if (ipAddress === '::1') ipAddress = '127.0.0.1';
    if (ipAddress?.startsWith('::ffff:')) ipAddress = ipAddress.replace('::ffff:', '');

    const userAgent = (req.headers['user-agent'] || '').slice(0, 500) || null;
    return { ipAddress, userAgent };
};

// For testing
const formatIstTimestamp = (value) => {
    if (!value) return null;
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return value;

    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
    }).formatToParts(date);

    const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    return `${map.year}-${map.month}-${map.day} ${map.hour}:${map.minute}:${map.second}`;
};

export const getLoginHistory = async (req, res, next) => {
    try {
        const adminId = req.admin?.id;
        const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
        const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 100);
        const offset = (page - 1) * limit;

        const { rows, total } = await getAdminLoginHistoryByAdminId(adminId, limit, offset);
        const totalPages = Math.max(Math.ceil(total / limit), 1);

        const history = rows.map((row) => ({
            ...row,
            logged_in_at_ist: formatIstTimestamp(row.logged_in_at),
        }));

        return res.status(200).json({
            success: true,
            message: 'Login history retrieved successfully',
            data: {
                history,
                pagination: {
                    page,
                    limit,
                    total,
                    totalPages,
                },
            },
        });
    } catch (error) {
        next(error);
    }
};

export const deleteLoginHistoryEntry = async (req, res, next) => {
    try {
        const adminId = req.admin?.id;
        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                error: { message: 'Invalid login history ID' },
            });
        }

        const deleted = await deleteAdminLoginHistoryById(id, adminId);
        if (!deleted) {
            return res.status(404).json({
                success: false,
                error: { message: 'Login history entry not found' },
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Login history entry deleted successfully',
        });
    } catch (error) {
        next(error);
    }
};

export const bulkDeleteLoginHistoryEntries = async (req, res, next) => {
    try {
        const adminId = req.admin?.id;
        const rawIds = req.body?.ids;

        if (!Array.isArray(rawIds) || rawIds.length === 0) {
            return res.status(400).json({
                success: false,
                error: { message: 'Please provide at least one login history ID to delete' },
            });
        }

        const ids = [...new Set(rawIds.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0))];
        if (ids.length === 0) {
            return res.status(400).json({
                success: false,
                error: { message: 'Invalid login history IDs' },
            });
        }

        const deletedCount = await deleteAdminLoginHistoryByIds(ids, adminId);

        return res.status(200).json({
            success: true,
            message: `${deletedCount} login history ${deletedCount === 1 ? 'entry' : 'entries'} deleted successfully`,
            data: { deletedCount },
        });
    } catch (error) {
        next(error);
    }
};

/**
 * Admin Login Controller
 * POST /api/v1/admin/auth/login
 */

export const login = async (req, res, next) => {
    try {
        const { email, password } = req.body;
        const { ipAddress, userAgent } = getClientMeta(req);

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
            await createAdminLoginHistory({
                adminId: admin.id,
                ipAddress,
                userAgent,
                status: 'failed',
                failureReason: 'Invalid email or password',
            });
            throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
        }

        await updateAdminLastLogin(admin.id);

        await createAdminLoginHistory({
            adminId: admin.id,
            ipAddress,
            userAgent,
            status: 'success',
        });

        const token = jwt.sign(
            {
                id: admin.id,
                email: admin.email,
                roleId: admin.role_id,
                roleSlug: admin.role.slug,
                name: admin.name,
            },
            config.jwt.accessSecret,
            {
                expiresIn: config.jwt.adminAccessExpiresIn
            }
        );

        const adminProfile = {
            id: admin.id,
            name: admin.name,
            email: admin.email,
            phone: admin.phone,
            profile_image: admin.profile_image,
            avatar_url: admin.profile_image,
            is_active: admin.is_active,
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
        const profileImage = req.body.profile_image !== undefined
            ? req.body.profile_image
            : (req.body.avatar_url !== undefined ? req.body.avatar_url : req.body.image_url);

        const updateFields = [];
        const queryParams = [];

        if (name !== undefined) {
            updateFields.push('name = ?');
            queryParams.push(name.trim());
        }
        if (phone !== undefined) {
            updateFields.push('phone = ?');
            queryParams.push(phone ? phone.trim() : null);
        }
        if (profileImage !== undefined) {
            updateFields.push('profile_image = ?');
            queryParams.push(profileImage ? profileImage.trim() : null);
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
 * Upload Admin Profile Avatar File (with deduplication)
 * POST /api/v1/admin/auth/profile/avatar
 */
export const uploadAvatarController = async (req, res, next) => {
    try {
        if (!req.file) {
            throw new AppError(400, 'NO_FILE', 'Please select an image file to upload as your profile avatar');
        }

        const adminId = req.admin.id;
        const uploadDir = path.join(process.cwd(), 'uploads', 'avatars');
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }

        // 1. Resize and optimize to WebP buffer first
        const optimizedBuffer = await sharp(req.file.buffer)
            .resize(500, 500, { fit: 'cover' })
            .webp({ quality: 85 })
            .toBuffer();

        // 2. Hash optimized binary content to avoid duplicate files on disk
        const fileHash = crypto
            .createHash('sha256')
            .update(optimizedBuffer)
            .digest('hex')
            .slice(0, 20);

        const filename = `avatar-${fileHash}.webp`;
        const filepath = path.join(uploadDir, filename);

        // 3. Only write to disk if this exact image doesn't already exist
        if (!fs.existsSync(filepath)) {
            await fs.promises.writeFile(filepath, optimizedBuffer);
        }

        const avatarUrl = `/uploads/avatars/${filename}`;

        await pool.query(
            'UPDATE admins SET profile_image = ?, updated_at = NOW() WHERE id = ?',
            [avatarUrl, adminId]
        );

        const updatedAdmin = await findAdminById(adminId);

        return sendSuccess(
            res,
            {
                admin: updatedAdmin,
                profile_image: avatarUrl,
                avatar_url: avatarUrl,
            },
            'Profile image uploaded and updated successfully',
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