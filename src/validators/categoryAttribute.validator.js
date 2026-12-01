import { z } from 'zod';

const optionSchema = z.object({
    value_en: z.string().trim().min(1, 'Option (EN) is required').max(150),
    value_ar: z.string().trim().max(150).optional().default(''),
    display_order: z.coerce.number().int().min(0).optional().default(0),
});

export const createAttributeSchema = z.object({
    field_name: z
        .string()
        .trim()
        .max(100)
        .transform((val) =>
            val
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '_')
                .replace(/^_+|_+$/g, '')
        )
        .optional(),
    label_en: z.string().trim().min(1, 'English label is required').max(150),
    label_ar: z.string().trim().max(150).optional().default(''),
    field_type: z.enum(['text', 'number', 'select', 'multiselect', 'radio', 'boolean']).default('text'),
    is_required: z.boolean().optional().default(false),
    display_order: z.coerce.number().int().min(0).optional().default(0),
    placeholder_en: z.string().trim().max(200).nullable().optional(),
    placeholder_ar: z.string().trim().max(200).nullable().optional(),
    unit: z.string().trim().max(50).nullable().optional(),
    options: z.array(optionSchema).optional().default([]),
});

export const updateAttributeSchema = z.object({
    label_en: z.string().trim().min(1).max(150).optional(),
    label_ar: z.string().trim().max(150).optional(),
    field_type: z.enum(['text', 'number', 'select', 'multiselect', 'radio', 'boolean']).optional(),
    is_required: z.boolean().optional(),
    display_order: z.coerce.number().int().min(0).optional(),
    placeholder_en: z.string().trim().max(200).nullable().optional(),
    placeholder_ar: z.string().trim().max(200).nullable().optional(),
    unit: z.string().trim().max(50).nullable().optional(),
    options: z.array(optionSchema).optional(),
});
