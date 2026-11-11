import bcrypt from 'bcrypt';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/response.js';
import {
    getAllAdmins,
    findAdminById,
    findAdminByEmail,
    createAdmin as createAdminModel,
    updateAdmin as updateAdminModel,
    deleteAdmin as deleteAdminModel,
} from '../models/admin.model.js';
import { findRoleById } from '../models/role.model.js';

/**
 * Get paginated list of admins
 * GET /api/v1/admin/auth/admins
 * Query is pre-validated by `validate(adminQuerySchema)`.
 */
export const getAdmins = async (req, res, next) => {
    try {
        const { page, limit, search } = req.query;

        const { admins, total } = await getAllAdmins({ page, limit, search });

        const totalPages = Math.ceil(total / limit);
        const meta = {
            page,
            limit,
            total,
            totalPages,
            hasNextPage: page < totalPages,
            hasPrevPage: page > 1,
        };

        return sendSuccess(res, admins, 'Admins retrieved successfully', 200, meta);
    } catch (error) {
        next(error);
    }
};

/**
 * Get single admin by ID
 * GET /api/v1/admin/auth/admins/:id
 * Params are pre-validated by `validate(adminParamSchema)`.
 */
export const getAdminById = async (req, res, next) => {
    try {
        const { id } = req.params;
        const admin = await findAdminById(id);

        if (!admin) {
            throw new AppError(404, 'NOT_FOUND', `Admin with ID ${id} not found`);
        }

        return sendSuccess(res, admin, 'Admin retrieved successfully', 200);
    } catch (error) {
        next(error);
    }
};

/**
 * Create a new admin account
 * POST /api/v1/admin/auth/admins
 */
export const createAdmin = async (req, res, next) => {
    try {
        const { name, email, password, roleId, phone, isActive } = req.body;

        const role = await findRoleById(roleId);
        if (!role) {
            throw new AppError(404, 'NOT_FOUND', `Role with ID ${roleId} not found`);
        }

        const existing = await findAdminByEmail(email);
        if (existing) {
            throw new AppError(409, 'CONFLICT', 'An admin with this email address already exists');
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const newAdminId = await createAdminModel({
            roleId,
            name,
            email,
            password: hashedPassword,
            phone,
            isActive,
        });

        const createdAdmin = await findAdminById(newAdminId);
        return sendSuccess(res, createdAdmin, 'Admin account created successfully', 201);
    } catch (error) {
        next(error);
    }
};

/**
 * Update an existing admin account
 * PUT /api/v1/admin/auth/admins/:id
 * Body and params are pre-validated by `validate(updateAdminSchema)`.
 */
export const updateAdmin = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { name, email, phone, roleId, isActive, password } = req.body;

        // 1. Check if admin exists
        const existing = await findAdminById(id);
        if (!existing) {
            throw new AppError(404, 'NOT_FOUND', `Admin with ID ${id} not found`);
        }

        const updatePayload = {};

        if (name !== undefined) updatePayload.name = name;
        if (phone !== undefined) updatePayload.phone = phone;
        if (isActive !== undefined) updatePayload.isActive = isActive;

        if (email !== undefined) {
            const duplicate = await findAdminByEmail(email);
            if (duplicate && duplicate.id !== id) {
                throw new AppError(409, 'CONFLICT', 'An admin with this email address already exists');
            }
            updatePayload.email = email;
        }

        if (roleId !== undefined) {
            const role = await findRoleById(roleId);
            if (!role) {
                throw new AppError(404, 'NOT_FOUND', `Role with ID ${roleId} not found`);
            }
            updatePayload.roleId = roleId;
        }

        if (password !== undefined) {
            updatePayload.password = await bcrypt.hash(password, 10);
        }

        await updateAdminModel(id, updatePayload);
        const updatedAdmin = await findAdminById(id);

        return sendSuccess(res, updatedAdmin, 'Admin updated successfully', 200);
    } catch (error) {
        next(error);
    }
};

/**
 * Delete an admin account
 * DELETE /api/v1/admin/auth/admins/:id
 * Params are pre-validated by `validate(adminParamSchema)`.
 */
export const deleteAdmin = async (req, res, next) => {
    try {
        const { id } = req.params;

        // Prevent self-deletion
        if (req.admin && req.admin.id === id) {
            throw new AppError(400, 'BAD_REQUEST', 'You cannot delete your own admin account');
        }

        const admin = await findAdminById(id);
        if (!admin) {
            throw new AppError(404, 'NOT_FOUND', `Admin with ID ${id} not found`);
        }

        if (admin.role.slug === 'super_admin') {
            throw new AppError(403, 'FORBIDDEN', 'Super Admin accounts cannot be deleted');
        }

        await deleteAdminModel(id);
        return sendSuccess(res, null, 'Admin account deleted successfully', 200);
    } catch (error) {
        next(error);
    }
};
