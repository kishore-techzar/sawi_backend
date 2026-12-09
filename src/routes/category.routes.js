import express from 'express';
import {
    getCategories,
    getCategoryById,
    createCategory,
    updateCategory,
    toggleCategoryStatus,
    hideCategory,
    unhideCategory,
    deleteCategory,
    getUserCategories,
} from '../controllers/category.controller.js';
import { authenticateAdmin, optionalAuthenticateAdmin,authenticateUser  } from '../middleware/auth.middleware.js';
import { requirePermission } from '../middleware/requirePermission.js';
import { validate } from '../middleware/validate.js';
import { uploadCategoryImg } from '../middleware/upload.middleware.js';
// import { optimizeCategoryThumbnail } from '../middleware/optimize.middleware.js';
import { optimizeImage } from '../middleware/optimize.middleware.js';
import { uploadCategoryThumbnail } from '../controllers/category.controller.js';
import {
    categoryParamSchema, categoryQuerySchema, createCategorySchema, updateCategorySchema, toggleCategoryStatusSchema,
    hideCategorySchema,
} from '../validators/category.validator.js';
import {
    getCategoryAttributesAdmin,
    createCategoryAttribute,
    updateCategoryAttribute,
    deleteCategoryAttribute,
} from '../controllers/categoryAttribute.controller.js';
import {
    createAttributeSchema,
    updateAttributeSchema,
} from '../validators/categoryAttribute.validator.js';

import pool from '../config/database.js';
import config from '../config/environment.js';

const router = express.Router();
const userAuth = authenticateUser({ pool, config });  

/**
 * @route   GET /api/v1/categories/user
 * @desc    Fetch categories and nested subcategories for marketplace mobile app
 */
router.get('/user',userAuth, getUserCategories);

/**
 * @route   GET /api/v1/categories
 * @desc    List categories for Admin panel and public listings with counts and search
 */
router.get('/', optionalAuthenticateAdmin, validate(categoryQuerySchema), getCategories);

/**
 * @route   POST /api/v1/categories
 * @desc    Create a new category or subcategory with EN and AR names
 */
router.post('/', authenticateAdmin, requirePermission('category.create'), validate(createCategorySchema), createCategory);

/**
 * @route   GET /api/v1/categories/:id
 * @desc    Get category details with list of its subcategories
 */
router.get('/:id', optionalAuthenticateAdmin, validate(categoryParamSchema), getCategoryById);

/**
 * @route   PUT /api/v1/categories/:id
 * @desc    Update category or subcategory
 */
router.put('/:id', authenticateAdmin, requirePermission('category.update'), validate(updateCategorySchema), updateCategory);

/**
 * @route   PATCH /api/v1/categories/:id/status
 * @desc    Quick toggle active / inactive status
 */
router.patch('/:id/status', authenticateAdmin, requirePermission('category.update'), validate(toggleCategoryStatusSchema), toggleCategoryStatus);

/**
 * @route   PATCH /api/v1/categories/:id/hide
 * @route   POST /api/v1/categories/:id/hide
 */
router.patch('/:id/hide', authenticateAdmin, requirePermission('category.update'), validate(hideCategorySchema), hideCategory);
router.post('/:id/hide', authenticateAdmin, requirePermission('category.update'), validate(hideCategorySchema), hideCategory);

/**
 * @route   PATCH /api/v1/categories/:id/unhide
 * @desc    Explicitly unhide a category / subcategory
 */
router.patch('/:id/unhide', authenticateAdmin, requirePermission('category.update'), validate(categoryParamSchema), unhideCategory);

/**
 * @route   DELETE /api/v1/categories/:id
 * @desc    Delete category and cascade delete its subcategories
 */
router.delete('/:id', authenticateAdmin, requirePermission('category.delete'), validate(categoryParamSchema), deleteCategory);

/**
 * Dynamic Category Attributes (Form Fields) Management
 */
router.get('/:id/attributes', authenticateAdmin, getCategoryAttributesAdmin);
router.post('/:id/attributes', authenticateAdmin, requirePermission('category.update'), validate(createAttributeSchema), createCategoryAttribute);
router.put('/:id/attributes/:attrId', authenticateAdmin, requirePermission('category.update'), validate(updateAttributeSchema), updateCategoryAttribute);
router.delete('/:id/attributes/:attrId', authenticateAdmin, requirePermission('category.update'), deleteCategoryAttribute);

/**
 * @route   POST /api/v1/categories/upload-image
 * @desc    Upload category or subcategory thumbnail image
 */
router.post(
    '/upload-image',
    authenticateAdmin,
    requirePermission('category.create'),
    uploadCategoryImg,
    optimizeImage('categories'),
    uploadCategoryThumbnail
);

export default router;
