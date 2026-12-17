import { parsePagination } from '../utils/pagination.js';

/**
 * Global pagination middleware.
 * Attaches `req.pagination = { page, limit, offset }` to every request.
 *
 * @param {object} [options]
 * @param {number} [options.defaultPage=1]
 * @param {number} [options.defaultLimit=10]
 * @param {number} [options.maxLimit=100]
 */
export const paginationMiddleware = (options = {}) => (req, res, next) => {
    req.pagination = parsePagination(req.query, options);
    next();
};
