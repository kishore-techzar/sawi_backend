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
import { authenticateAdmin, optionalAuthenticateAdmin } from '../middleware/auth.middleware.js';
import { requirePermission } from '../middleware/requirePermission.js';
import { validate } from '../middleware/validate.js';
import {
  categoryParamSchema,
  categoryQuerySchema,
  createCategorySchema,
  updateCategorySchema,
  toggleCategoryStatusSchema,
  hideCategorySchema,
} from '../validators/category.validator.js';

const router = express.Router();

// =============================================================================
// PUBLIC & MOBILE APP ROUTES (No auth required)
// Matches screens in media_1794806300442_ef556b4b.jpg
// =============================================================================

/**
 * @route   GET /api/v1/categories/user
 * @desc    Fetch categories and nested subcategories for marketplace mobile app
 * @access  Public
 */
router.get('/user', getUserCategories);
router.get('/mobile', getUserCategories);

// =============================================================================
// ADMIN CATEGORY MANAGEMENT ROUTES
// Matches screens in media_1794806219956_f31e224b.png
// =============================================================================

/**
 * @route   GET /api/v1/categories
 * @desc    List categories for Admin panel and public listings with counts and search
 * @access  Public (Guest) / Private (Authenticated Admin)
 */
router.get(
  '/',
  optionalAuthenticateAdmin,
  validate(categoryQuerySchema),
  getCategories
);

/**
 * @route   POST /api/v1/categories
 * @desc    Create a new category or subcategory with EN and AR names
 * @access  Private (Permission: category.create)
 */
router.post(
  '/',
  authenticateAdmin,
  requirePermission('category.create'),
  validate(createCategorySchema),
  createCategory
);

/**
 * @route   GET /api/v1/categories/:id
 * @desc    Get category details with list of its subcategories
 * @access  Public (Guest) / Private (Authenticated Admin)
 */
router.get(
  '/:id',
  optionalAuthenticateAdmin,
  validate(categoryParamSchema),
  getCategoryById
);

/**
 * @route   PUT /api/v1/categories/:id
 * @desc    Update category or subcategory
 * @access  Private (Permission: category.update)
 */
router.put(
  '/:id',
  authenticateAdmin,
  requirePermission('category.update'),
  validate(updateCategorySchema),
  updateCategory
);

/**
 * @route   PATCH /api/v1/categories/:id/status
 * @desc    Quick toggle active / inactive status
 * @access  Private (Permission: category.update)
 */
router.patch(
  '/:id/status',
  authenticateAdmin,
  requirePermission('category.update'),
  validate(toggleCategoryStatusSchema),
  toggleCategoryStatus
);

/**
 * @route   PATCH /api/v1/categories/:id/hide
 * @route   POST /api/v1/categories/:id/hide
 * @desc    Hide or unhide a category / subcategory (matching 'Hide Category' in UI)
 * @access  Private (Permission: category.update)
 */
router.patch(
  '/:id/hide',
  authenticateAdmin,
  requirePermission('category.update'),
  validate(hideCategorySchema),
  hideCategory
);
router.post(
  '/:id/hide',
  authenticateAdmin,
  requirePermission('category.update'),
  validate(hideCategorySchema),
  hideCategory
);

/**
 * @route   PATCH /api/v1/categories/:id/unhide
 * @desc    Explicitly unhide a category / subcategory
 * @access  Private (Permission: category.update)
 */
router.patch(
  '/:id/unhide',
  authenticateAdmin,
  requirePermission('category.update'),
  validate(categoryParamSchema),
  unhideCategory
);

/**
 * @route   DELETE /api/v1/categories/:id
 * @desc    Delete category and cascade delete its subcategories
 * @access  Private (Permission: category.delete)
 */
router.delete(
  '/:id',
  authenticateAdmin,
  requirePermission('category.delete'),
  validate(categoryParamSchema),
  deleteCategory
);

export default router;
