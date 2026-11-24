import { z } from 'zod';

/**
 * Calculates age based on UAE Timezone (Asia/Dubai)
 */
export const calculateAgeInUAE = (dobString) => {
    // Current date in UAE
    const uaeDateStr = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Dubai',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date());

    const [currentYear, currentMonth, currentDay] = uaeDateStr.split('-').map(Number);
    const [birthYear, birthMonth, birthDay] = dobString.split('-').map(Number);

    let age = currentYear - birthYear;
    if (
        currentMonth < birthMonth ||
        (currentMonth === birthMonth && currentDay < birthDay)
    ) {
        age--;
    }
    return age;
};

/**
 * Schema for POST /api/v1/me/profile (Initial Creation)
 */
export const createProfileSchema = z.object({
    display_name: z
        .string()
        .trim()
        .min(2, 'Display name must be at least 2 characters')
        .max(100, 'Display name must not exceed 100 characters'),
    date_of_birth: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date of birth must be in YYYY-MM-DD format')
        .refine((dob) => {
            const age = calculateAgeInUAE(dob);
            return age >= 18;
        }, {
            message: 'You must be 18 or older',
            path: ['date_of_birth'],
        }),
    avatar_url: z.string().trim().max(500).nullable().optional(),
    avatar_key: z.string().trim().max(255).nullable().optional(),
    area_name: z.string().trim().min(2, 'Area name is required').max(150),
    lat: z.coerce.number().min(-90).max(90, 'Invalid latitude'),
    lng: z.coerce.number().min(-180).max(180, 'Invalid longitude'),
    emirate: z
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
        .optional(),
    city: z.string().trim().max(100).nullable().optional(),
    address_line1: z.string().trim().max(255).nullable().optional(),
    address_line2: z.string().trim().max(255).nullable().optional(),
});

/**
 * Schema for PATCH /api/v1/me/profile (Edit Profile)
 * NOTE: date_of_birth is strictly NOT allowed to be updated!
 */
export const updateProfileSchema = z.object({
    display_name: z
        .string()
        .trim()
        .min(2, 'Display name must be at least 2 characters')
        .max(100, 'Display name must not exceed 100 characters')
        .optional(),
    date_of_birth: z.any().optional(),
    avatar_url: z.string().trim().max(500).nullable().optional(),
    avatar_key: z.string().trim().max(255).nullable().optional(),
    area_name: z.string().trim().min(2).max(150).optional(),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
    emirate: z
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
        .optional(),
    city: z.string().trim().max(100).nullable().optional(),
    address_line1: z.string().trim().max(255).nullable().optional(),
    address_line2: z.string().trim().max(255).nullable().optional(),
}).superRefine((data, ctx) => {
    if (data.date_of_birth !== undefined) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Date of birth is used for age verification and cannot be changed once set. Please contact support if you need assistance.',
            path: ['date_of_birth'],
        });
    }
});
