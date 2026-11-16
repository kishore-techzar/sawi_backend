import { z } from 'zod';

/**
 * Schema for Category ID route parameter
 */
export const categoryParamSchema = z.object({
    params: z.object({
        id: z.coerce
            .number({ invalid_type_error: 'Category ID must be a numeric value' })
            .int('Category ID must be an integer')
            .positive('Category ID must be a positive number'),
    }),
});

/**
 * Schema for querying Categories (Admin & Public listings)
 */
export const categoryQuerySchema = z.object({
    query: z.object({
        search: z.string().trim().optional(),
        status: z.enum(['active', 'inactive', 'all']).optional().default('all'),
        parent_id: z.union([
            z.literal('null'),
            z.literal('root'),
            z.literal('all'),
            z.coerce.number().int().positive(),
        ]).optional(),
        include_subcategories: z.union([
            z.boolean(),
            z.enum(['true', 'false', '1', '0']),
        ]).transform((val) => val === true || val === 'true' || val === '1').optional().default(false),
        is_hidden: z.union([
            z.boolean(),
            z.enum(['true', 'false', '1', '0', 'all']),
        ]).optional(),
        page: z.coerce.number().int().positive().optional().default(1),
        limit: z.coerce.number().int().positive().max(100).optional().default(10),
        sort_by: z.enum(['display_order', 'name_en', 'created_at', 'id']).optional().default('display_order'),
        sort_order: z.enum(['ASC', 'DESC', 'asc', 'desc']).optional().default('ASC'),
    }).optional(),
});

/**
 * Schema for creating a new Category or Subcategory
 * Only English name is strictly required; Arabic name, slug, status, display_order are auto-handled
 */
export const createCategorySchema = z.object({
    body: z.object({
        name_en: z
            .string({ required_error: 'English category name is required' })
            .trim()
            .min(2, 'English name must be at least 2 characters')
            .max(100, 'English name must not exceed 100 characters'),
        name_ar: z
            .string()
            .trim()
            .max(100, 'Arabic name must not exceed 100 characters')
            .optional()
            .or(z.literal(''))
            .nullable(),
        slug: z
            .string()
            .trim()
            .max(120, 'Slug must not exceed 120 characters')
            .optional()
            .or(z.literal(''))
            .nullable(),
        parent_id: z.coerce
            .number()
            .int()
            .positive('Parent category ID must be a positive number')
            .nullable()
            .optional(),
        description_en: z.string().trim().max(1000).optional().or(z.literal('')).nullable(),
        description_ar: z.string().trim().max(1000).optional().or(z.literal('')).nullable(),
        icon_url: z.string().trim().max(500).optional().or(z.literal('')).nullable(),
        image_url: z.string().trim().max(500).optional().or(z.literal('')).nullable(),
        status: z.enum(['active', 'inactive']).optional().default('active'),
        display_order: z.coerce.number().int().min(0).optional().default(1),
    }),
});

/**
 * Schema for updating an existing Category or Subcategory
 */
export const updateCategorySchema = z.object({
    params: z.object({
        id: z.coerce.number().int().positive('Category ID must be a positive number'),
    }),
    body: z
        .object({
            name_en: z.string().trim().min(2).max(100).optional(),
            name_ar: z.string().trim().max(100).optional().or(z.literal('')).nullable(),
            slug: z.string().trim().max(120).optional().or(z.literal('')).nullable(),
            parent_id: z.coerce
                .number()
                .int()
                .positive('Parent category ID must be a positive number')
                .nullable()
                .optional(),
            description_en: z.string().trim().max(1000).optional().or(z.literal('')).nullable(),
            description_ar: z.string().trim().max(1000).optional().or(z.literal('')).nullable(),
            icon_url: z.string().trim().max(500).optional().or(z.literal('')).nullable(),
            image_url: z.string().trim().max(500).optional().or(z.literal('')).nullable(),
            status: z.enum(['active', 'inactive']).optional(),
            display_order: z.coerce.number().int().min(0).optional(),
        })
        .refine((data) => Object.keys(data).length > 0, {
            message: 'At least one field must be provided to update',
        }),
});

/**
 * Schema for quick category status toggle
 */
export const toggleCategoryStatusSchema = z.object({
    params: z.object({
        id: z.coerce.number().int().positive('Category ID must be a positive number'),
    }),
    body: z.object({
        status: z.enum(['active', 'inactive'], {
            required_error: 'Status is required and must be active or inactive',
        }),
    }),
});

/**
 * Schema for Hide / Unhide Category API
 * Supports PATCH/POST /api/v1/categories/:id/hide
 * Body can explicitly set is_hidden, or omit for automatic toggle
 */
export const hideCategorySchema = z.object({
    params: z.object({
        id: z.coerce.number().int().positive('Category ID must be a positive number'),
    }),
    body: z.object({
        is_hidden: z.union([
            z.boolean(),
            z.enum(['true', 'false', '1', '0']),
        ]).transform((val) => val === true || val === 'true' || val === '1').optional(),
        hidden: z.union([
            z.boolean(),
            z.enum(['true', 'false', '1', '0']),
        ]).transform((val) => val === true || val === 'true' || val === '1').optional(),
        status: z.enum(['active', 'inactive']).optional(),
    }).optional().default({}),
});
