/**
 * Parse pagination parameters from query object.
 *
 * @param {object} query - Express req.query or plain object
 * @param {object} [options]
 * @param {number} [options.defaultPage=1]
 * @param {number} [options.defaultLimit=10]
 * @param {number} [options.maxLimit=100]
 * @returns {{ page: number, limit: number, offset: number }}
 */
export const parsePagination = (
    query = {},
    { defaultPage = 1, defaultLimit = 10, maxLimit = 100 } = {}
) => {
    const rawPage = parseInt(query.page, 10);
    const rawLimit = parseInt(query.limit, 10);

    const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : defaultPage;
    const limit = Number.isFinite(rawLimit) && rawLimit > 0
        ? Math.min(rawLimit, maxLimit)
        : defaultLimit;
    const offset = (page - 1) * limit;

    return { page, limit, offset };
};

/**
 * Build standardized pagination metadata.
 *
 * @param {{ page: number, limit: number, total: number }} params
 * @returns {{ page: number, limit: number, total: number, totalPages: number, hasNextPage: boolean, hasPrevPage: boolean }}
 */
export const buildPaginationMeta = ({ page, limit, total }) => {
    const safeTotal = Math.max(Number(total) || 0, 0);
    const totalPages = Math.max(Math.ceil(safeTotal / limit), 1);

    return {
        page,
        limit,
        total: safeTotal,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
    };
};
