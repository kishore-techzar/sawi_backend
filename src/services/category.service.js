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
} from '../models/category.model.js';

// generate URL-safe slugs from English name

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
    let { name_en, name_ar, slug, parent_id, description_en, description_ar, icon_url, image_url, status = 'active', display_order = 1, } = categoryData;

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

    // 1. Auto-convert/translate to Arabic if name_ar is not provided by user
    if (!name_ar || typeof name_ar !== 'string' || !name_ar.trim()) {
        name_ar = await translateToArabic(name_en);
    } else {
        name_ar = name_ar.trim();
    }

    // Auto-translate description if English provided but Arabic is not
    if (description_en && description_en.trim() && (!description_ar || !description_ar.trim())) {
        description_ar = await translateToArabic(description_en);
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

    // 2. If parent_id provided, ensure parent exists and is a main category
    if (parent_id) {
        const parent = await findCategoryById(parent_id);
        if (!parent) {
            throw new AppError(404, 'PARENT_NOT_FOUND', `Parent category with ID ${parent_id} does not exist`);
        }
        // Prevent 3-level nesting (Parent of subcategory must be root)
        if (parent.parent_id !== null) {
            throw new AppError(400, 'INVALID_PARENT', 'Subcategories cannot have child subcategories (maximum 2-level hierarchy)');
        }
    }

    // 3. Auto-generate clean slug from English name if not provided or empty
    let categorySlug = slug && slug.trim() ? slugify(slug) : slugify(name_en);
    if (!categorySlug) {
        categorySlug = `cat-${Date.now()}`;
    }

    // Check slug conflict and make unique if needed
    let existing = await findCategoryBySlug(categorySlug);
    if (existing) {
        categorySlug = `${categorySlug}-${Date.now().toString().slice(-4)}`;
    }

    // 4. Default status to 'active' and display_order to 1
    const finalStatus = status || 'active';
    const finalDisplayOrder = display_order !== undefined && display_order !== null ? Number(display_order) : 1;

    const newId = await createCategoryModel({
        name_en: name_en.trim(),
        name_ar,
        slug: categorySlug,
        parent_id: parent_id ? Number(parent_id) : null,
        description_en: description_en && description_en.trim() ? description_en.trim() : null,
        description_ar: description_ar && description_ar.trim() ? description_ar.trim() : null,
        icon_url: icon_url && icon_url.trim() ? icon_url.trim() : null,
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

    // Check duplicate on update (excluding current category ID)
    const duplicate = await findDuplicateCategory(targetNameEn, targetNameAr, targetParentId, id);
    if (duplicate) {
        throw new AppError(409, 'DUPLICATE_CATEGORY', `Another category with the name '${targetNameEn}' already exists at this hierarchy level.`);
    }

    // 1. If updating parent_id, prevent setting self as parent or invalid parent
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

        // Check if the new target parent is hidden or inactive
        if (parent.is_hidden === 1 || parent.status === 'inactive') {
            throw new AppError(
                400,
                'PARENT_INACTIVE_OR_HIDDEN',
                `Cannot move this category under '${parent.name_en}' because the target parent category is hidden or inactive.`
            );
        }
    }

    // 2. If name_en updated and name_ar not provided/empty, auto-translate
    if (updateData.name_en && (updateData.name_ar === '' || updateData.name_ar === null)) {
        updateData.name_ar = await translateToArabic(updateData.name_en);
    }

    // 3. Slug handling
    if (updateData.slug && updateData.slug.trim()) {
        const cleanSlug = slugify(updateData.slug);
        const slugClash = await findCategoryBySlug(cleanSlug, id);
        if (slugClash) {
            throw new AppError(409, 'SLUG_CONFLICT', `Category slug '${cleanSlug}' is already in use by another category`);
        }
        updateData.slug = cleanSlug;
    } else if (updateData.name_en && (updateData.slug === '' || !existingCategory.slug)) {
        updateData.slug = slugify(updateData.name_en);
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

    // If shouldHide is null or undefined, toggle the current state
    const isCurrentlyHidden = Boolean(category.is_hidden || category.status === 'inactive');
    const targetHide = (shouldHide === null || shouldHide === undefined) ? !isCurrentlyHidden : Boolean(shouldHide);

    await updateCategoryHideStatusModel(id, targetHide, adminId || null);
    return await findCategoryById(id);
};

//  Service: Delete category

// export const deleteCategoryById = async (id) => {
//     const category = await findCategoryById(id);
//     if (!category) {
//         throw new AppError(404, 'NOT_FOUND', `Category with ID ${id} was not found`);
//     }
//     await deleteCategoryModel(id);
//     return { id, message: `Category '${category.name_en}' and all its subcategories were deleted successfully` };
// };

export const deleteCategoryById = async (id) => {
    const category = await findCategoryById(id);
    if (!category) {
        throw new AppError(404, 'NOT_FOUND', `Category with ID ${id} was not found`);
    }

    // Oru vela ithu oru subcategory ah iruntha (parent_id iruntha), 
    // athai delete panrathuku badhila root-ku move panrom (parent_id = NULL)
    if (category.parent_id !== null) {
        await pool.query('UPDATE categories SET parent_id = NULL WHERE id = ?', [id]);
        return {
            id,
            message: `Subcategory '${category.name_en}' is now moved to main categories successfully`
        };
    }

    // Main category ah iruntha mothama delete panrathu (cascade delete handles subcategories)
    await deleteCategoryModel(id);
    return {
        id,
        message: `Category '${category.name_en}' and all its subcategories were deleted successfully`
    };
};

/**
 * Service: User Mobile App Category Hierarchy
 */
export const getUserCategoryFlow = async (lang = 'en') => {
    return await getUserCategoriesHierarchy(lang);
};
