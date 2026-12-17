import { sendSuccess } from '../utils/response.js';
import {
    listCategories,
    getCategoryDetails,
    createNewCategory,
    updateExistingCategory,
    toggleCategoryStatus as toggleCategoryStatusService,
    hideCategoryService,
    deleteCategoryById,
    getUserCategoryFlow,
} from '../services/category.service.js';

/**
 * Controller: Get categories list for Admin
 * GET /api/v1/categories
 */
export const getCategories = async (req, res, next) => {
    try {
        const status = req.admin ? req.query.status : 'active';

        const result = await listCategories({
            search: req.query.search,
            status,
            parentId: req.query.parentId || req.query.parent_id,
            include_subcategories: req.query.include_subcategories,
            is_hidden: req.query.is_hidden,
            page: req.pagination.page,
            limit: req.pagination.limit,
            sortBy: req.query.sort_by,
            sortOrder: req.query.sort_order,
        });

        return sendSuccess(res, result, 'Categories retrieved successfully', 200);
    } catch (error) {
        next(error);
    }
};

/**
 * Controller: Get single Category by ID with subcategories
 * GET /api/v1/categories/:id
 */
export const getCategoryById = async (req, res, next) => {
    try {
        const { id } = req.params;
        const category = await getCategoryDetails(id);
        return sendSuccess(res, category, 'Category details retrieved successfully', 200);
    } catch (error) {
        next(error);
    }
};

/**
 * Controller: Create new Category or Subcategory
 * POST /api/v1/categories
 */
export const createCategory = async (req, res, next) => {
    try {
        const adminId = req.admin?.id || null;
        const created = await createNewCategory(req.body, adminId);
        const itemType = created.parent_id ? 'Subcategory' : 'Category';
        return sendSuccess(res, created, `${itemType} '${created.name_en}' created successfully`, 201);
    } catch (error) {
        next(error);
    }
};

/**
 * Controller: Update existing Category or Subcategory
 * PUT /api/v1/categories/:id
 */
export const updateCategory = async (req, res, next) => {
    try {
        const adminId = req.admin?.id || null;
        const updated = await updateExistingCategory(
            req.params.id,
            req.body,
            adminId
        );

        return sendSuccess(
            res,
            updated,
            `Category '${updated.name_en}' updated successfully`,
            200
        );
    } catch (error) {
        next(error);
    }
};

/**
 * Controller: Toggle Category Active/Inactive status
 * PATCH /api/v1/categories/:id/status
 */
export const toggleCategoryStatus = async (req, res, next) => {
    try {
        const adminId = req.admin?.id || null;
        const updated = await toggleCategoryStatusService(
            req.params.id,
            req.body.status,
            adminId
        );

        return sendSuccess(
            res,
            updated,
            `Category '${updated.name_en}' is now ${req.body.status}`,
            200
        );
    } catch (error) {
        next(error);
    }
};

/**
 * Controller: Hide Category / Subcategory
 * PATCH /api/v1/categories/:id/hide
 * POST /api/v1/categories/:id/hide
 */
export const hideCategory = async (req, res, next) => {
    try {
        const { id } = req.params;
        const adminId = req.admin?.id || null;

        let shouldHide = null;
        if (req.body?.is_hidden !== undefined) {
            shouldHide = req.body.is_hidden;
        } else if (req.body?.hidden !== undefined) {
            shouldHide = req.body.hidden;
        } else if (req.body?.status !== undefined) {
            shouldHide = req.body.status === 'inactive';
        }

        const updated = await hideCategoryService(id, shouldHide, adminId);
        const actionLabel = updated.is_hidden || updated.status === 'inactive' ? 'hidden' : 'visible';

        return sendSuccess(res, updated, `Category '${updated.name_en}' is now ${actionLabel}`, 200);
    } catch (error) {
        next(error);
    }
};

/**
 * Controller: Explicitly Unhide Category / Subcategory
 * PATCH /api/v1/categories/:id/unhide
 */
export const unhideCategory = async (req, res, next) => {
    try {
        const { id } = req.params;
        const adminId = req.admin?.id || null;
        const updated = await hideCategoryService(id, false, adminId);

        return sendSuccess(res, updated, `Category '${updated.name_en}' is now visible`, 200);
    } catch (error) {
        next(error);
    }
};

/**
 * DELETE /api/v1/categories/:id
 */
export const deleteCategory = async (req, res, next) => {
    try {
        const { id } = req.params;
        const result = await deleteCategoryById(id);
        return sendSuccess(res, result, result.message, 200);
    } catch (error) {
        next(error);
    }
};

// ******************* testing user & mobile api for showing active categories **************************

/**
 * Controller: User App Category Hierarchy Flow
 * GET /api/v1/categories/user
 * GET /api/v1/categories/mobile
 */
export const getUserCategories = async (req, res, next) => {
    try {
        const lang = req.query.lang === 'ar' || req.headers['accept-language']?.startsWith('ar') ? 'ar' : 'en';
        const hierarchy = await getUserCategoryFlow(lang);
        return sendSuccess(
            res,
            {
                language: lang,
                total_categories: hierarchy.length,
                categories: hierarchy,
            },
            'User categories retrieved successfully',
            200
        );
    } catch (error) {
        next(error);
    }
};

/**
 * Controller: Upload Category Image
 * POST /api/v1/categories/upload-image Single image upload
 */
export const uploadCategoryThumbnail = async (req, res, next) => {
    try {
        if (!req.file) {
            throw new AppError(400, 'NO_FILE_PROVIDED', 'Please upload an image file');
        }

        return sendSuccess(
            res,
            { image_url: req.file.imageUrl },
            'Category image optimized and uploaded successfully',
            201
        );
    } catch (error) {
        next(error);
    }
};

// multiple image upload
// export const uploadCategoryThumbnail = async (req, res, next) => {
//     try {
//         // req.files is an array when using multer.array()
//         const uploadedFile = req.files?.[0]; // Get the first image if multiple were uploaded
//         console.log("Images", req.files);

//         if (!uploadedFile) {
//             throw new AppError(400, 'NO_FILE_PROVIDED', 'Please upload an image file');
//         }

//         return sendSuccess(
//             res,
//             { image_url: uploadedFile.imageUrl }, // Attached by optimize middleware
//             'Category image optimized and uploaded successfully',
//             201
//         );
//     } catch (error) {
//         next(error);
//     }
// };