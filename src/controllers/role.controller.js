import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/response.js';
import {
  getAllRoles as getAllRolesModel,
  findRoleById,
  findRoleBySlug,
  createRole as createRoleModel,
  updateRole as updateRoleModel,
  deleteRole as deleteRoleModel,
} from '../models/role.model.js';
import {
  getAllPermissions as getAllPermissionsModel,
  getPermissionsGroupedByModule,
} from '../models/permission.model.js';

/**
 * Get all roles
 * GET /api/v1/roles
 */
export const getRoles = async (req, res, next) => {
  try {
    const roles = await getAllRolesModel();
    return sendSuccess(res, roles, 'Roles retrieved successfully', 200);
  } catch (error) {
    next(error);
  }
};

/**
 * Get single role by ID with permissions
 * GET /api/v1/roles/:id
 * Params pre-validated by `validate(roleParamSchema)`
 */
export const getRoleById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const role = await findRoleById(id);

    if (!role) {
      throw new AppError(404, 'NOT_FOUND', `Role with ID ${id} not found`);
    }

    return sendSuccess(res, role, 'Role retrieved successfully', 200);
  } catch (error) {
    next(error);
  }
};

/**
 * Create a new custom role
 * POST /api/v1/roles
 * Body pre-validated by `validate(createRoleSchema)`
 */
export const createRole = async (req, res, next) => {
  try {
    const { name, slug, description, permissionIds } = req.body;

    const roleSlug = slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

    const existing = await findRoleBySlug(roleSlug);
    if (existing) {
      throw new AppError(409, 'CONFLICT', `A role with slug '${roleSlug}' already exists`);
    }

    const newRoleId = await createRoleModel({
      name,
      slug: roleSlug,
      description,
      permissionIds,
    });

    const createdRole = await findRoleById(newRoleId);
    return sendSuccess(res, createdRole, 'Role created successfully', 201);
  } catch (error) {
    next(error);
  }
};

/**
 * Update an existing role and its permissions
 * PUT /api/v1/roles/:id
 * Body and params pre-validated by `validate(updateRoleSchema)`
 */
export const updateRole = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, description, permissionIds } = req.body;

    const role = await findRoleById(id);
    if (!role) {
      throw new AppError(404, 'NOT_FOUND', `Role with ID ${id} not found`);
    }

    // Protect super_admin permissions from being stripped
    if (role.slug === 'super_admin' && permissionIds && permissionIds.length === 0) {
      throw new AppError(400, 'BAD_REQUEST', 'Cannot remove permissions from the Super Admin role');
    }

    await updateRoleModel(id, { name, description, permissionIds });
    const updatedRole = await findRoleById(id);

    return sendSuccess(res, updatedRole, 'Role updated successfully', 200);
  } catch (error) {
    next(error);
  }
};

/**
 * Delete a custom role
 * DELETE /api/v1/roles/:id
 * Params pre-validated by `validate(roleParamSchema)`
 */
export const deleteRole = async (req, res, next) => {
  try {
    const { id } = req.params;

    const role = await findRoleById(id);
    if (!role) {
      throw new AppError(404, 'NOT_FOUND', `Role with ID ${id} not found`);
    }

    if (role.slug === 'super_admin' || role.slug === 'admin') {
      throw new AppError(403, 'FORBIDDEN', 'Default system roles cannot be deleted');
    }

    await deleteRoleModel(id);
    return sendSuccess(res, null, 'Role deleted successfully', 200);
  } catch (error) {
    // Foreign key constraint violation if admins are actively assigned
    if (error.code === 'ER_ROW_IS_REFERENCED_2') {
      return next(
        new AppError(
          400,
          'ROLE_IN_USE',
          'Cannot delete role because one or more admins are currently assigned to it. Reassign them first.'
        )
      );
    }
    next(error);
  }
};

/**
 * Get all available permissions grouped by module
 * GET /api/v1/roles/permissions
 */
export const getAllPermissions = async (req, res, next) => {
  try {
    const grouped = await getPermissionsGroupedByModule();
    const list = await getAllPermissionsModel();

    return sendSuccess(
      res,
      {
        grouped,
        permissions: list,
      },
      'Permissions retrieved successfully',
      200
    );
  } catch (error) {
    next(error);
  }
};
