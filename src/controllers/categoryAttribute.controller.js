import { sendSuccess } from '../utils/response.js';
import { AppError } from '../utils/AppError.js';
import { translateToArabic } from '../utils/translate.js';
import { findCategoryById } from '../models/category.model.js';
import {
    getAttributesByCategoryId,
    findAttributeById,
    createCategoryAttributeModel,
    updateCategoryAttributeModel,
    deleteCategoryAttributeModel,
} from '../models/categoryAttribute.model.js';

/**
 * GET /api/v1/categories/:id/attributes
 * List all dynamic form attributes for a category
 */
export const getCategoryAttributesAdmin = async (req, res, next) => {
    try {
        const categoryId = Number(req.params.id);
        const category = await findCategoryById(categoryId);
        if (!category) {
            throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
        }
        const attributes = await getAttributesByCategoryId(categoryId);
        return sendSuccess(res, attributes, 'Category attributes retrieved successfully', 200);
    } catch (err) {
        next(err);
    }
};

/**
 * POST /api/v1/categories/:id/attributes
 * Add a new dynamic attribute to a category
 */
export const createCategoryAttribute = async (req, res, next) => {
    try {
        const categoryId = Number(req.params.id);
        const category = await findCategoryById(categoryId);
        if (!category) {
            throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Category not found');
        }

        // Form fields belong to subcategories only (users always post under a subcategory)
        if (category.parent_id === null) {
            throw new AppError(400, 'SUBCATEGORY_REQUIRED', 'Fields can only be added to subcategories');
        }

        const payload = { ...req.body };

        // Auto-generate field_name from label_en if not provided
        if (!payload.field_name) {
            payload.field_name = payload.label_en
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '_')
                .replace(/^_+|_+$/g, '') || `field_${Date.now()}`;
        }

        // Prevent duplicate field_name in the same category
        const existing = await getAttributesByCategoryId(categoryId);
        if (existing.some((a) => a.field_name === payload.field_name)) {
            throw new AppError(409, 'DUPLICATE_FIELD', `Field "${payload.field_name}" already exists in this category`);
        }

        // Auto-generate Arabic label if not provided
        if (!payload.label_ar || !payload.label_ar.trim()) {
            payload.label_ar = await translateToArabic(payload.label_en);
        }

        const attributeId = await createCategoryAttributeModel(categoryId, payload);
        const attributes = await getAttributesByCategoryId(categoryId);
        const created = attributes.find((a) => a.id === attributeId);

        return sendSuccess(res, created, 'Category attribute created successfully', 201);
    } catch (err) {
        next(err);
    }
};

/**
 * PUT /api/v1/categories/:id/attributes/:attrId
 * Update a category attribute
 */
export const updateCategoryAttribute = async (req, res, next) => {
    try {
        const categoryId = Number(req.params.id);
        const attrId = Number(req.params.attrId);

        const attr = await findAttributeById(attrId);
        if (!attr || Number(attr.category_id) !== categoryId) {
            throw new AppError(404, 'ATTRIBUTE_NOT_FOUND', 'Attribute not found for this category');
        }

        const payload = { ...req.body };
        if (payload.label_en && (!payload.label_ar || !payload.label_ar.trim())) {
            payload.label_ar = await translateToArabic(payload.label_en);
        }

        await updateCategoryAttributeModel(attrId, payload);
        const attributes = await getAttributesByCategoryId(categoryId);
        const updated = attributes.find((a) => a.id === attrId);

        return sendSuccess(res, updated, 'Category attribute updated successfully', 200);
    } catch (err) {
        next(err);
    }
};

/**
 * DELETE /api/v1/categories/:id/attributes/:attrId
 * Delete a category attribute
 */
export const deleteCategoryAttribute = async (req, res, next) => {
    try {
        const categoryId = Number(req.params.id);
        const attrId = Number(req.params.attrId);

        const attr = await findAttributeById(attrId);
        if (!attr || Number(attr.category_id) !== categoryId) {
            throw new AppError(404, 'ATTRIBUTE_NOT_FOUND', 'Attribute not found for this category');
        }

        await deleteCategoryAttributeModel(attrId);
        return sendSuccess(res, { id: attrId, deleted: true }, 'Category attribute deleted successfully', 200);
    } catch (err) {
        next(err);
    }
};
