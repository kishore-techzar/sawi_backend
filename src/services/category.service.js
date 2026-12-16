import pool from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { translateToArabic } from '../utils/translate.js';
import {
    getAllCategories as getAllCategoriesModel,
    findCategoryById,
    findCategoryBySlug,
    findDuplicateCategory,
    createCategory as createCategoryModel,
    updateCategory as updateCategoryModel,
    updateCategoryStatus as updateCategoryStatusModel,
    updateCategoryHideStatus as updateCategoryHideStatusModel,
    deleteCategory as deleteCategoryModel,
    getUserCategoriesHierarchy,
    deactivateChildCategories
} from '../models/category.model.js';


export const slugify = (text) => {
    return text.toString().toLowerCase().trim().replace(/[\s\W-]+/g, '-').replace(/^-+|-+$/g, '');
};

//  List Categories with filters & pagination

export const listCategories = async (options) => {
    return await getAllCategoriesModel(options);
};

// Get single Category by ID with subcategories
export const getCategoryDetails = async (id) => {
    const category = await findCategoryById(id);
    if (!category) {
        throw new AppError(404, 'NOT_FOUND', `Category with ID ${id} was not found`);
    }
    return category;
};

// create new category
export const createNewCategory = async (categoryData, adminId = null) => {
    let { name_en, name_ar, slug, parent_id, image_url, status = 'active', display_order = 1, } = categoryData;
    const cleanParentId = parent_id ? Number(parent_id) : null;

    if (cleanParentId) {
        const parent = await findCategoryById(cleanParentId);
        if (!parent) {
            throw new AppError(404, 'PARENT_NOT_FOUND', `Parent category with ID ${cleanParentId} does not exist`);
        }

        // Prevent 3-level nesting
        if (parent.parent_id !== null) {
            throw new AppError(400, 'INVALID_PARENT', 'Subcategories cannot have child subcategories (maximum 2-level hierarchy)');
        }

        // Prevent adding subcategories under a hidden or inactive parent!
        if (parent.is_hidden === 1 || parent.status === 'inactive') {
            throw new AppError(
                400,
                'PARENT_INACTIVE_OR_HIDDEN',
                `Cannot create a subcategory under '${parent.name_en}' because the parent category is currently hidden or inactive.`
            );
        }
    }

    const duplicate = await findDuplicateCategory(name_en, name_ar, cleanParentId);
    if (duplicate) {
        throw new AppError(409, 'DUPLICATE_CATEGORY', `A category with the name '${name_en}' already exists at this hierarchy level.`);
    }

    if (!name_ar || typeof name_ar !== 'string' || !name_ar.trim()) {
        try {
            name_ar = await translateToArabic(name_en);
        } catch (err) {
            console.error('Translation to Arabic failed, falling back to English name:', err?.message || err);
            name_ar = name_en;
        }
    } else {
        name_ar = name_ar.trim();
    }

    if (cleanParentId) {
        const parent = await findCategoryById(cleanParentId);
        if (!parent) {
            throw new AppError(404, 'PARENT_NOT_FOUND', `Parent category with ID ${cleanParentId} does not exist`);
        }
        if (parent.parent_id !== null) {
            throw new AppError(400, 'INVALID_PARENT', 'Subcategories cannot have child subcategories (maximum 2-level hierarchy)');
        }
    }

    // If parent_id provided, ensure parent exists and is a main category
    if (parent_id) {
        const parent = await findCategoryById(parent_id);
        if (!parent) {
            throw new AppError(404, 'PARENT_NOT_FOUND', `Parent category with ID ${parent_id} does not exist`);
        }
        if (parent.parent_id !== null) {
            throw new AppError(400, 'INVALID_PARENT', 'Subcategories cannot have child subcategories (maximum 2-level hierarchy)');
        }
    }

    // Auto-generate clean slug from English name if not provided or empty
    let categorySlug = slug && slug.trim() ? slugify(slug) : slugify(name_en);
    if (!categorySlug) {
        categorySlug = `cat-${Date.now()}`;
    }

    // Check slug conflict and make unique if needed
    let existing = await findCategoryBySlug(categorySlug);
    if (existing) {
        categorySlug = `${categorySlug}-${Date.now().toString().slice(-4)}`;
    }

    // Default status to 'active' and display_order to 1
    const finalStatus = status || 'active';
    const finalDisplayOrder = display_order !== undefined && display_order !== null ? Number(display_order) : 1;

    const newId = await createCategoryModel({
        name_en: name_en.trim(),
        name_ar,
        slug: categorySlug,
        parent_id: parent_id ? Number(parent_id) : null,
        image_url: image_url && image_url.trim() ? image_url.trim() : null,
        status: finalStatus,
        is_hidden: finalStatus === 'inactive' ? 1 : 0,
        display_order: finalDisplayOrder,
        created_by: adminId || null,
        updated_by: adminId || null,
    });

    return await findCategoryById(newId);
};

// Update existing category

export const updateExistingCategory = async (id, updateData, adminId = null) => {
    const existingCategory = await findCategoryById(id);
    if (!existingCategory) {
        throw new AppError(404, 'NOT_FOUND', `Category with ID ${id} was not found`);
    }

    const targetParentId = updateData.parent_id !== undefined ? (updateData.parent_id ? Number(updateData.parent_id) : null) : existingCategory.parent_id;
    const targetNameEn = updateData.name_en || existingCategory.name_en;
    const targetNameAr = updateData.name_ar || existingCategory.name_ar;

    const duplicate = await findDuplicateCategory(targetNameEn, targetNameAr, targetParentId, id);
    if (duplicate) {
        throw new AppError(409, 'DUPLICATE_CATEGORY', `Another category with the name '${targetNameEn}' already exists at this hierarchy level.`);
    }

    // Parent validation checks...
    if (updateData.parent_id !== undefined && updateData.parent_id !== null) {
        if (Number(updateData.parent_id) === Number(id)) {
            throw new AppError(400, 'INVALID_PARENT', 'A category cannot be its own parent');
        }

        const parent = await findCategoryById(updateData.parent_id);
        if (!parent) {
            throw new AppError(404, 'PARENT_NOT_FOUND', `Parent category with ID ${updateData.parent_id} does not exist`);
        }

        if (parent.parent_id !== null) {
            throw new AppError(400, 'INVALID_PARENT', 'Target parent is already a subcategory');
        }

        if (parent.is_hidden === 1 || parent.status === 'inactive') {
            throw new AppError(
                400,
                'PARENT_INACTIVE_OR_HIDDEN',
                `Cannot move this category under '${parent.name_en}' because the target parent category is hidden or inactive.`
            );
        }
    }

    if (updateData.name_en && (updateData.name_ar === '' || updateData.name_ar === null || updateData.name_ar === undefined)) {
        try {
            updateData.name_ar = await translateToArabic(updateData.name_en);
        } catch (err) {
            console.error('Translation to Arabic failed during update:', err?.message || err);
            updateData.name_ar = existingCategory.name_ar || updateData.name_en;
        }
    }

    const oldGeneratedSlug = slugify(existingCategory.name_en);
    const hasNameChanged = updateData.name_en && updateData.name_en !== existingCategory.name_en;

    // If name changed, and the frontend either didn't send a slug, or just echoed back the old slug/old generated slug
    if (hasNameChanged && (!updateData.slug || updateData.slug === existingCategory.slug || updateData.slug === oldGeneratedSlug)) {
        let generatedSlug = slugify(updateData.name_en);
        const slugClash = await findCategoryBySlug(generatedSlug, id);
        if (slugClash) {
            generatedSlug = `${generatedSlug}-${Date.now().toString().slice(-4)}`;
        }
        updateData.slug = generatedSlug;
    } else if (updateData.slug !== undefined && updateData.slug.trim()) {
        // If the admin typed a brand new custom slug explicitly
        const cleanSlug = slugify(updateData.slug);
        const slugClash = await findCategoryBySlug(cleanSlug, id);
        if (slugClash) {
            throw new AppError(409, 'SLUG_CONFLICT', `Category slug '${cleanSlug}' is already in use by another category`);
        }
        updateData.slug = cleanSlug;
    } else {
        delete updateData.slug;
    }

    await updateCategoryModel(id, { ...updateData, updated_by: adminId || null });
    return await findCategoryById(id);
};

//  Toggle category status
export const toggleCategoryStatus = async (id, status, adminId = null) => {
    const category = await findCategoryById(id);
    if (!category) {
        throw new AppError(404, 'NOT_FOUND', `Category with ID ${id} was not found`);
    }

    await updateCategoryStatusModel(id, status, adminId || null);
    return await findCategoryById(id);
};

// Service: Hide or Unhide Category / Subcategory
export const hideCategoryService = async (id, shouldHide = true, adminId = null) => {
    const category = await findCategoryById(id);
    if (!category) {
        throw new AppError(404, 'NOT_FOUND', `Category with ID ${id} was not found`);
    }
    const isCurrentlyHidden = Boolean(category.is_hidden || category.status === 'inactive');
    const targetHide = (shouldHide === null || shouldHide === undefined) ? !isCurrentlyHidden : Boolean(shouldHide);

    await updateCategoryHideStatusModel(id, targetHide, adminId || null);

    // OPTION 2: If this is a Main Category (parent_id is null), cascade the hide/unhide state to all its child subcategories!
    if (category.parent_id === null) {
        await pool.query(
            `UPDATE categories 
             SET is_hidden = ?, status = ?, updated_by = ?, updated_at = CURRENT_TIMESTAMP 
             WHERE parent_id = ?`,
            [targetHide ? 1 : 0, targetHide ? 'inactive' : 'active', adminId || null, id]
        );
    }

    return await findCategoryById(id);
};


export const deleteCategoryById = async (id, adminId = null) => {

    const category = await findCategoryById(id);

    if (!category) {
        throw new AppError(404, 'NOT_FOUND', `Category with ID ${id} was not found`);
    }

    // Check if this category (or any of its subcategories) has listings
    const [countRows] = await pool.query(
        `SELECT COUNT(*) AS post_count
         FROM listings
         WHERE category_id = ? OR subcategory_id = ?
            OR category_id IN (SELECT id FROM categories WHERE parent_id = ?)
            OR subcategory_id IN (SELECT id FROM categories WHERE parent_id = ?)`,
        [id, id, id, id]
    );

    const postCount = Number(countRows[0]?.post_count || 0);
    if (postCount > 0) {
        throw new AppError(
            409,
            'CATEGORY_HAS_POSTS',
            `Cannot delete '${category.name_en}' because it has ${postCount} listing(s). Hide it instead.`
        );
    }

    // Hard delete: remove attributes, child subcategories (if main), and the category itself
    await pool.query(
        `DELETE FROM category_attributes
         WHERE category_id = ? OR category_id IN (SELECT id FROM categories WHERE parent_id = ?)`,
        [id, id]
    );

    if (category.parent_id === null) {
        await pool.query(`DELETE FROM categories WHERE parent_id = ?`, [id]);
    }

    await deleteCategoryModel(id);

    return {
        id,
        action: category.parent_id !== null ? 'subcategory_deleted' : 'category_deleted',
        message: `${category.parent_id !== null ? 'Subcategory' : 'Category'} '${category.name_en}' deleted permanently`
    };
};


// export const deleteCategoryById = async (id) => {
//     const category = await findCategoryById(id);
//     if (!category) {
//         throw new AppError(404, 'NOT_FOUND', `Category with ID ${id} was not found`);
//     }

//     if (category.parent_id !== null) {
//         await moveSubcategoryToRoot(id);
//         return {
//             id,
//             message: `Subcategory '${category.name_en}' is now moved to main categories successfully`
//         };
//     }

//     await deleteCategoryModel(id);
//     return {
//         id, message: `Category '${category.name_en}' and all its subcategories were deleted successfully`
//     };
// };

/**
 * Service: User Mobile App Category Hierarchy
 */
export const getUserCategoryFlow = async (lang = 'en') => {
    return await getUserCategoriesHierarchy(lang);
};
