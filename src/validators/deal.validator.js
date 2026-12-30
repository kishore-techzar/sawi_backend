import { z } from 'zod';

const optionalNumber = (fieldName, schema) =>
    z.preprocess(
        (val) => (val === '' || val === null || val === undefined ? undefined : val),
        z.coerce
            .number({ invalid_type_error: `${fieldName} must be a valid number` })
            .pipe(schema)
            .optional()
    );

export const markSoldSchema = z.preprocess(
    (val) => val ?? {},
    z.object({
        final_price: optionalNumber(
            'final_price',
            z.number().nonnegative('final_price must be greater than or equal to 0')
        ),
    })
);

export const declineDealSchema = z.preprocess(
    (val) => val ?? {},
    z.object({
        reason: z
            .preprocess(
                (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
                z.string().trim().max(500, 'Reason must not exceed 500 characters').nullable().optional()
            ),
    })
);

const optionalComment = z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
    z.string().trim().max(500, 'Comment must not exceed 500 characters').nullable().optional()
);

export const reviewSchema = z
    .object({
        rating: z.preprocess(
            (val) => (val === '' || val === null || val === undefined ? undefined : val),
            z.coerce
                .number({
                    required_error: 'Rating is required',
                    invalid_type_error: 'Rating must be a number',
                })
                .min(1, 'Rating must be between 1 and 5')
                .max(5, 'Rating must be between 1 and 5')
                .multipleOf(0.5, 'Rating must be in increments of 0.5')
        ),
        comment: optionalComment,
        review_text: optionalComment,
    })
    .transform((data) => ({
        rating: data.rating,
        comment: data.comment ?? data.review_text ?? null,
    }));

export const pendingReviewsQuerySchema = z.object({
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(50).default(20),
    include_dismissed: z
        .preprocess(
            (val) => val === true || val === 'true' || val === '1' || val === 1,
            z.boolean()
        )
        .default(false),
});
