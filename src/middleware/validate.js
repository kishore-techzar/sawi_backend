import { ZodError } from 'zod';
import { AppError } from '../utils/AppError.js';

/**
 * Enterprise-grade validation middleware utilizing Zod schemas.
 * Validates, strips unallowed properties, and coerces/sanitizes `req.body`, `req.query`, and `req.params`.
 *
 * @param {import('zod').ZodTypeAny} schema - Zod schema expecting shape { body?, query?, params? }
 * @returns {import('express').RequestHandler}
 */
export const validate = (schema) => async (req, res, next) => {
    try {
        const parsed = await schema.parseAsync({
            body: req.body,
            query: req.query,
            params: req.params,
        });

        if (parsed.body !== undefined) req.body = parsed.body;
        if (parsed.query !== undefined) {
            Object.defineProperty(req, 'query', {
                value: parsed.query,
                writable: true,
                enumerable: true,
                configurable: true,
            });
        }
        if (parsed.params !== undefined) {
            Object.defineProperty(req, 'params', {
                value: parsed.params,
                writable: true,
                enumerable: true,
                configurable: true,
            });
        }

        next();
    } catch (error) {
        if (error instanceof ZodError) {
            const details = error.issues.map((issue) => {
                const field = issue.path.length > 1 ? issue.path.slice(1).join('.') : issue.path.join('.');
                return {
                    field,
                    message: issue.message,
                };
            });

            // Send the actual error message(s) instead of a generic fallback
            const exactMessage =
                details.length === 1
                    ? details[0].message
                    : details.map((d) => d.message).join(', ');

            return next(
                new AppError(
                    400,
                    'VALIDATION_ERROR',
                    exactMessage,
                    details
                )
            );
        }

        next(error);
    }
};

export default validate;