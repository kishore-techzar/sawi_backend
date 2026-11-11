import { z } from 'zod';

/**
 * Schema for Role ID route parameter
 */
export const roleParamSchema = z.object({
  params: z.object({
    id: z.coerce
      .number({ invalid_type_error: 'Role ID must be a numeric value' })
      .int('Role ID must be an integer')
      .positive('Role ID must be a positive number'),
  }),
});

/**
 * Schema for creating a new custom Role
 */
export const createRoleSchema = z.object({
  body: z.object({
    name: z
      .string({ required_error: 'Role name is required' })
      .trim()
      .min(2, 'Role name must be at least 2 characters')
      .max(50, 'Role name must not exceed 50 characters'),
    slug: z
      .string()
      .trim()
      .min(2, 'Slug must be at least 2 characters')
      .max(50, 'Slug must not exceed 50 characters')
      .regex(/^[a-z0-9_-]+$/, 'Slug can only contain lowercase alphanumeric characters, dashes, and underscores')
      .optional(),
    description: z
      .string()
      .trim()
      .max(255, 'Description cannot exceed 255 characters')
      .optional()
      .nullable(),
    permissionIds: z
      .array(
        z.coerce
          .number()
          .int()
          .positive('Permission ID must be a positive integer'),
        { invalid_type_error: 'Permission IDs must be an array of IDs' }
      )
      .optional()
      .default([]),
  }),
});

/**
 * Schema for updating an existing Role
 */
export const updateRoleSchema = z.object({
  params: z.object({
    id: z.coerce.number().int().positive('Role ID must be a positive number'),
  }),
  body: z
    .object({
      name: z.string().trim().min(2, 'Name must be at least 2 characters').max(50).optional(),
      description: z.string().trim().max(255).optional().nullable(),
      permissionIds: z
        .array(
          z.coerce.number().int().positive('Permission ID must be a positive integer')
        )
        .optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided to update',
    }),
});

