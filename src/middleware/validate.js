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

        // Reassign sanitized, parsed, and coerced values to Express request
        // Note: In Express 5, req.query is a getter-only property on the prototype,
        // so we use Object.defineProperty to override it cleanly on the request instance.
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
                // Remove the top-level container ('body', 'query', 'params') for clean client-facing field names
                const field = issue.path.length > 1 ? issue.path.slice(1).join('.') : issue.path.join('.');
                return {
                    field,
                    message: issue.message,
                };
            });

            return next(
                new AppError(
                    400,
                    'VALIDATION_ERROR',
                    details.length === 1 ? details[0].message : 'Request validation failed',
                    details
                )
            );
        }

        next(error);
    }
};

export default validate;

