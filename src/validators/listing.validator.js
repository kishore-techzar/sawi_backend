import { z } from 'zod';

/**
 * Validator for creating a new marketplace listing
 */

// Rejects "", null, undefined before coercing to a valid number >= 0
const requiredNumber = (fieldName) =>
    z.preprocess(
        (val) => (val === '' || val === null || val === undefined ? undefined : val),
        z.coerce
            .number({
                required_error: `${fieldName} is required`,
                invalid_type_error: `${fieldName} must be a valid number`,
            })
            .nonnegative(`${fieldName} must be greater than or equal to 0`)
    );

// Converts "" to null so empty strings don't turn into 0
const optionalCoordinate = (min, max, fieldName) =>
    z.preprocess(
        (val) => (val === '' || val === null || val === undefined ? null : val),
        z.coerce
            .number({ invalid_type_error: `${fieldName} must be a valid number` })
            .min(min)
            .max(max)
            .nullable()
            .optional()
    );

// Converts "" to null for optional string fields
const optionalString = (maxLen) =>
    z.preprocess(
        (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
        z.string().trim().max(maxLen).nullable().optional()
    );

export const createListingSchema = z.object({
    category_id: z.coerce.number().int().positive('Category is required'),
    subcategory_id: z.coerce.number().int().positive('Subcategory is required'),
    title: z
        .string({ required_error: 'Title is required' })
        .trim()
        .min(2, 'Title must be at least 2 characters')
        .max(255),

    // Optional description
    description: z.string().trim().max(2000).nullable().optional().default(''),

    // Strictly required price (rejects "")
    price: requiredNumber('Price'),

    currency: z
        .string({ required_error: 'Currency is required' })
        .trim()
        .length(3, 'Currency must be a 3-letter code')
        .default('AED')
        .transform((c) => c.toUpperCase()),

    item_condition: z.enum(['new', 'used'], {
        required_error: 'Condition is required',
        invalid_type_error: 'Condition must be either new or used',
    }),

    // Single required Location field matching the mobile UI ("Downtown Dubai")
    location: z
        .string({ required_error: 'Location is required' })
        .trim()
        .min(2, 'Location is required')
        .max(255),

    // Optional granular location fields (populated if available, null if "")
    country: optionalString(100),
    emirate: z.preprocess(
        (val) => (val === '' ? null : val),
        z
            .enum([
                'Abu Dhabi',
                'Dubai',
                'Sharjah',
                'Ajman',
                'Umm Al Quwain',
                'Ras Al Khaimah',
                'Fujairah',
            ])
            .nullable()
            .optional()
    ),
    city: optionalString(100),
    area_name: optionalString(150),
    address: optionalString(255),
    lat: optionalCoordinate(-90, 90, 'Latitude'),
    lng: optionalCoordinate(-180, 180, 'Longitude'),

    attributes: z.record(z.any()).optional().default({}),

    images: z
        .array(z.string().trim().min(1))
        .min(1, 'At least 1 image is required')
        .max(16, 'Maximum 15 images and 1 video allowed'),
});

/**
 * Validator for updating an existing listing
 * - Rejects empty payloads ({})
 * - Prevents clearing required fields (title, price, location, images)
 */
export const updateListingSchema = z
    .object({
        category_id: z.coerce.number().int().positive('Category must be valid').optional(),
        subcategory_id: z.coerce.number().int().positive('Subcategory must be valid').optional(),
        title: z
            .string()
            .trim()
            .min(2, 'Title must be at least 2 characters')
            .max(255, 'Title must not exceed 255 characters')
            .optional(),
        description: z.string().trim().max(2000, 'Description must not exceed 2000 characters').nullable().optional(),
        price: z.preprocess(
            (val) => (val === '' || val === null ? NaN : val),
            z.coerce
                .number({ invalid_type_error: 'Price must be a valid number' })
                .nonnegative('Price must be greater than or equal to 0')
                .optional()
        ),
        currency: z
            .string()
            .trim()
            .length(3, 'Currency must be a 3-letter code')
            .transform((c) => c.toUpperCase())
            .optional(),
        item_condition: z.enum(['new', 'used'], {
            invalid_type_error: 'Condition must be either new or used',
        }).optional(),
        location: z
            .string()
            .trim()
            .min(2, 'Location must be at least 2 characters')
            .max(255)
            .optional(),
        country: optionalString(100),
        emirate: z.preprocess(
            (val) => (val === '' ? null : val),
            z
                .enum([
                    'Abu Dhabi',
                    'Dubai',
                    'Sharjah',
                    'Ajman',
                    'Umm Al Quwain',
                    'Ras Al Khaimah',
                    'Fujairah',
                ])
                .nullable()
                .optional()
        ),
        city: optionalString(100),
        area_name: optionalString(150),
        address: optionalString(255),
        lat: optionalCoordinate(-90, 90, 'Latitude'),
        lng: optionalCoordinate(-180, 180, 'Longitude'),
        attributes: z.record(z.any()).optional(),
        images: z
            .array(z.string().trim().min(1, 'Image URL cannot be empty'))
            .min(1, 'At least 1 image is required')
            .max(16, 'Maximum 15 images and 1 video allowed')
            .optional(),
        status: z.enum(['active', 'sold', 'archived', 'hidden']).optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
        message: 'At least one field must be provided to update',
    });

// export const createListingSchema = z.object({
//     category_id: z.coerce.number().int().positive('Category is required'),
//     subcategory_id: z.coerce.number().int().positive('Subcategory is required'),
//     title: z.string().trim().min(2, 'Title must be at least 2 characters').max(255),
//     description: z.string().trim().min(1, 'Description is required').max(2000),
//     price: z.coerce.number().nonnegative('Price must be greater than or equal to 0'),
//     currency: z.string().trim().length(3).default('AED').transform(c => c.toUpperCase()),
//     // item_condition: z.enum(['new', 'used', 'like_new', 'used_good', 'used_fair', 'not_applicable']).default('used'),
//     item_condition: z.enum(['new', 'used']).default('used'),

//     country: z.string().trim().default('United Arab Emirates'),
//     emirate: z.enum([
//         'Abu Dhabi',
//         'Dubai',
//         'Sharjah',
//         'Ajman',
//         'Umm Al Quwain',
//         'Ras Al Khaimah',
//         'Fujairah'
//     ]).nullable().optional(),
//     city: z.string().trim().max(100).nullable().optional(),
//     area_name: z.string().trim().max(150).nullable().optional(),
//     address: z.string().trim().max(255).nullable().optional(),
//     lat: z.coerce.number().min(-90).max(90).nullable().optional(),
//     lng: z.coerce.number().min(-180).max(180).nullable().optional(),

//     // Dynamic attributes as key-value pairs (e.g. { brand: 'Apple', model: 'iPhone 15', storage: '128 GB' })
//     attributes: z.record(z.any()).optional().default({}),

//     // Images URLs if already uploaded via /api/v1/listings/upload-images
//     images: z.array(z.string().trim().min(1)).min(1, 'At least 1 image is required').max(16, 'Maximum 15 images and 1 video allowed'),
// });

/**
 * Validator for listing queries (filtering, browsing)
 */
export const listingQuerySchema = z.object({
    category_id: z.coerce.number().int().optional(),
    subcategory_id: z.coerce.number().int().optional(),
    user_id: z.coerce.number().int().optional(),
    exclude_me: z.coerce.boolean().optional().default(false),
    status: z.enum(['active', 'sold', 'all']).optional().default('active'),
    search: z.string().trim().optional(),
    emirate: z.string().trim().optional(),
    min_price: z.coerce.number().optional(),
    max_price: z.coerce.number().optional(),
    condition: z.string().trim().optional(),
    sort_by: z.enum(['newest', 'price_asc', 'price_desc', 'popular']).default('newest'),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(50).default(20),
    lat: z.coerce.number().optional(),
    lng: z.coerce.number().optional(),
    radius_km: z.coerce.number().positive().default(50),
});

export const REPORT_REASONS = [
    'Prohibited or illegal item',
    'Scam or fraud',
    'Misleading information',
    'Offensive content',
    'Spam or duplicate listing',
];

export const reportListingSchema = z.object({
    reason: z.enum(REPORT_REASONS, {
        required_error: 'Report reason is required',
        invalid_type_error: 'Invalid report reason',
    }),
    details: z.string().trim().max(500).nullable().optional(),
});
