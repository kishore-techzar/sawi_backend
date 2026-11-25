import { ZodError, ZodObject } from 'zod';
import { AppError } from '../utils/AppError.js';

export const validate = (schema) => async (req, res, next) => {
    let isWrappedRequestSchema = false;

    try {
        const shape = schema instanceof ZodObject ? schema.shape : null;
        isWrappedRequestSchema = Boolean(
            shape && ('body' in shape || 'query' in shape || 'params' in shape)
        );

        if (isWrappedRequestSchema) {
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
        } else {
            req.body = await schema.parseAsync(req.body);
        }

        next();
    } catch (error) {
        if (error instanceof ZodError) {
            const details = error.issues.map((issue) => {
                const rawPath =
                    isWrappedRequestSchema && issue.path[0] === 'body'
                        ? issue.path.slice(1)
                        : issue.path;
                return {
                    field: rawPath.join('.'),
                    message: issue.message,
                };
            });

            const exactMessage =
                details.length === 1
                    ? details[0].message
                    : details.map((d) => d.message).join(', ');

            return next(new AppError(400, 'VALIDATION_ERROR', exactMessage, details));
        }

        next(error);
    }
};

export default validate;