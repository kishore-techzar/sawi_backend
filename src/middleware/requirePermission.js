import { AppError } from '../utils/AppError.js';

/**
 * RBAC Permission Middleware Factory
 * Checks whether the authenticated admin has the required permission(s).
 * Super Admin (slug: 'super_admin') automatically bypasses all permission checks.
 *
 * @param {string|Array<string>} permissions - Single slug or array of required slugs
 * @param {Object} [options]
 * @param {boolean} [options.requireAll=false] - If true, requires all listed permissions instead of any
 */
export const requirePermission = (permissions, options = { requireAll: false }) => {
  const permList = Array.isArray(permissions) ? permissions : [permissions];

  return (req, res, next) => {
    if (!req.admin) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
    }

    // // Super Admin has full unrestricted access
    // if (req.admin.role?.slug === 'super_admin') {
    //   return next();
    // }

    const adminPerms = req.admin.permissions || [];

    const hasPermission = options.requireAll
      ? permList.every((p) => adminPerms.includes(p))
      : permList.some((p) => adminPerms.includes(p));

    if (!hasPermission) {
      return next(
        new AppError(
          403,
          'FORBIDDEN',
          `You do not have the required permission (${permList.join(', ')}) to access this resource`
        )
      );
    }

    next();
  };
};

export default requirePermission;

