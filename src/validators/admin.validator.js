import { z } from 'zod';

/**
 * Schema for Admin Login
 */
export const adminLoginSchema = z.object({
    body: z.object({
        email: z
            .string({ required_error: 'Email address is required' })
            .trim()
            .min(1, 'Email address cannot be empty')
            .email('Please provide a valid email address')
            .max(150, 'Email address cannot exceed 150 characters')
            .toLowerCase(),
        password: z
            .string({ required_error: 'Password is required' })
            .min(1, 'Password cannot be empty'),
    }),
});

/**
 * Schema for Admin ID route parameter
 */
export const adminParamSchema = z.object({
    params: z.object({
        id: z.coerce
            .number({ invalid_type_error: 'Admin ID must be a numeric value' })
            .int('Admin ID must be an integer')
            .positive('Admin ID must be a positive number'),
    }),
});

/**
 * Schema for querying/listing admins with pagination and search
 */
export const adminQuerySchema = z.object({
    query: z.object({
        page: z.coerce
            .number()
            .int()
            .positive('Page must be greater than 0')
            .default(1),
        limit: z.coerce
            .number()
            .int()
            .positive('Limit must be greater than 0')
            .max(100, 'Limit cannot exceed 100')
            .default(20),
        search: z
            .string()
            .trim()
            .max(100, 'Search keyword cannot exceed 100 characters')
            .optional()
            .default(''),
    }),
});

/**
 * Schema for creating a new Admin account
 */
export const createAdminSchema = z.object({
    body: z.object({
        name: z
            .string({ required_error: 'Name is required' })
            .trim()
            .min(2, 'Name must be at least 2 characters')
            .max(100, 'Name cannot exceed 100 characters'),
        email: z
            .string({ required_error: 'Email address is required' })
            .trim()
            .email('Please provide a valid email address')
            .max(150, 'Email address cannot exceed 150 characters')
            .toLowerCase(),
        password: z
            .string({ required_error: 'Password is required' })
            .min(8, 'Password must be at least 8 characters long')
            .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
            .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
            .regex(/[0-9]/, 'Password must contain at least one number'),
        roleId: z.coerce
            .number({ required_error: 'Role ID is required' })
            .int('Role ID must be an integer')
            .positive('Role ID must be a positive number'),
        phone: z
            .string()
            .trim()
            .regex(/^[+]?[0-9\s-]{7,20}$/, 'Invalid phone number format')
            .optional()
            .nullable(),
        profile_image: z
            .string()
            .trim()
            .max(500, 'Profile image URL cannot exceed 500 characters')
            .optional()
            .or(z.literal(''))
            .nullable(),
        avatar_url: z
            .string()
            .trim()
            .max(500, 'Avatar URL cannot exceed 500 characters')
            .optional()
            .or(z.literal(''))
            .nullable(),
        isActive: z.boolean().optional().default(true),
    }),
});

/**
 * Schema for updating an existing Admin account
 */
export const updateAdminSchema = z.object({
    params: z.object({
        id: z.coerce.number().int().positive('Admin ID must be a positive number'),
    }),
    body: z
        .object({
            name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100).optional(),
            email: z.string().trim().email('Please provide a valid email address').max(150).toLowerCase().optional(),
            password: z
                .string()
                .min(8, 'Password must be at least 8 characters long')
                .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
                .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
                .regex(/[0-9]/, 'Password must contain at least one number')
                .optional(),
            roleId: z.coerce.number().int().positive('Role ID must be a positive integer').optional(),
            phone: z
                .string()
                .trim()
                .regex(/^[+]?[0-9\s-]{7,20}$/, 'Invalid phone number format')
                .optional()
                .nullable(),
            profile_image: z
                .string()
                .trim()
                .max(500, 'Profile image URL cannot exceed 500 characters')
                .optional()
                .or(z.literal(''))
                .nullable(),
            avatar_url: z
                .string()
                .trim()
                .max(500, 'Avatar URL cannot exceed 500 characters')
                .optional()
                .or(z.literal(''))
                .nullable(),
            isActive: z.boolean().optional(),
        })
});

/**
 * Schema for updating own profile details (Name, Phone & Profile Image)
 */
export const updateProfileSchema = z.object({
    body: z
        .object({
            name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100).optional(),
            phone: z
                .string()
                .trim()
                .regex(/^[+]?[0-9\s-]{7,20}$/, 'Invalid phone number format')
                .optional()
                .nullable(),
            profile_image: z
                .string()
                .trim()
                .max(500, 'Profile image URL cannot exceed 500 characters')
                .optional()
                .or(z.literal(''))
                .nullable(),
            avatar_url: z
                .string()
                .trim()
                .max(500, 'Avatar URL cannot exceed 500 characters')
                .optional()
                .or(z.literal(''))
                .nullable(),
            image_url: z
                .string()
                .trim()
                .max(500, 'Image URL cannot exceed 500 characters')
                .optional()
                .or(z.literal(''))
                .nullable(),
        })
        .refine((data) => Object.keys(data).length > 0, {
            message: 'At least one field (name, phone, or profile_image) must be provided to update',
        }),
});

/**
 * Schema for changing own password
 */
export const changePasswordSchema = z.object({
    body: z.object({
        currentPassword: z.string({ required_error: 'Current password is required' }).min(1, 'Current password cannot be empty'),
        newPassword: z
            .string({ required_error: 'New password is required' })
            .min(8, 'New password must be at least 8 characters long')
            .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
            .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
            .regex(/[0-9]/, 'Password must contain at least one number'),
    }),
});