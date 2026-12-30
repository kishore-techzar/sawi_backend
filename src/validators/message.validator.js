import { z } from 'zod';

export const conversationIdParamsSchema = z.object({
    id: z.coerce.number().int().positive('Conversation id must be a positive integer'),
});

export const conversationListQuerySchema = z.object({
    tab: z.enum(['all', 'buying', 'selling']).default('all'),
    search: z.string().trim().max(100).optional().default(''),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(50).default(20),
});

const optionalMessageText = z
    .string()
    .trim()
    .min(1, 'Message text cannot be empty')
    .max(2000, 'Message must not exceed 2000 characters')
    .optional();

export const startConversationSchema = z
    .object({
        listing_id: z.coerce.number().int().positive('listing_id is required'),
        buyer_id: z.preprocess(
            (val) => (val === '' || val === null || val === undefined ? undefined : val),
            z.coerce.number().int().positive('buyer_id must be a positive integer').optional()
        ),
        text: optionalMessageText,
        message: optionalMessageText,
        body: optionalMessageText,
    })
    .transform((data) => ({
        listing_id: data.listing_id,
        buyer_id: data.buyer_id,
        text: data.text ?? data.message ?? data.body ?? null,
    }));

export const sendMessageSchema = z
    .object({
        text: optionalMessageText,
        message: optionalMessageText,
        body: optionalMessageText,
        type: z.enum(['text', 'image']).optional(),
        image_url: z.string().trim().min(1).max(500).optional(),
    })
    .transform((data) => {
        const text = data.text ?? data.message ?? data.body ?? null;
        const type = data.type ?? (data.image_url && !text ? 'image' : 'text');
        return {
            type,
            text,
            image_url: data.image_url ?? null,
        };
    })
    .superRefine((data, ctx) => {
        if (data.type === 'image') {
            if (!data.image_url) {
                ctx.addIssue({
                    code: 'custom',
                    path: ['image_url'],
                    message: 'image_url is required for image messages',
                });
            }
        } else if (!data.text) {
            ctx.addIssue({
                code: 'custom',
                path: ['text'],
                message: 'Message text is required',
            });
        }
    });

export const messageListQuerySchema = z.object({
    limit: z.coerce.number().int().positive().max(100).default(50),
    before_id: z.preprocess(
        (val) => (val === '' || val === null || val === undefined ? undefined : val),
        z.coerce.number().int().positive('before_id must be a positive integer').optional()
    ),
});

export const blockUserSchema = z.object({
    user_id: z.coerce.number().int().positive('user_id is required'),
});
