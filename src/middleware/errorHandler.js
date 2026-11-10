import config from '../config/environment.js';

/**
 * Global Centralized Error Handling Middleware
 * Intercepts all unhandled errors and formats them into a unified JSON envelope.
 */
export const errorHandler = (err, req, res, next) => {
  // 0. Delegate to default Express handler if headers already sent
  if (res.headersSent) {
    return next(err);
  }

  // 1. Handle specific, trusted Express & Body-Parser errors
  let statusCode;
  let errorCode;
  let message;
  let isTrusted = false;

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    errorCode = 'INVALID_JSON';
    message = 'Malformed JSON payload in request body';
    isTrusted = true;
  } else if (err.type === 'entity.too.large' || err.status === 413) {
    statusCode = 413;
    errorCode = 'PAYLOAD_TOO_LARGE';
    message = 'Request payload exceeds size limit';
    isTrusted = true;
  } else if (err.isOperational === true) {
    // Explicitly marked trusted application errors (AppError)
    statusCode = err.statusCode || err.status || 400;
    errorCode = err.code || 'BAD_REQUEST';
    message = err.message || 'An error occurred';
    isTrusted = true;
  } else {
    // Untrusted, unexpected, or external library errors (e.g., DB crash, file system, uncaught syntax)
    statusCode = 500;
    errorCode = 'INTERNAL_SERVER_ERROR';
    message = 'Internal server error';
    isTrusted = false;
  }

  // 2. Log untrusted unexpected errors safely without exposing request bodies or tokens
  if (!isTrusted) {
    console.error('[UNHANDLED]', req.method, req.originalUrl, err);
  }

  // 3. Ensure errorCode is formatted in standard UPPERCASE_SNAKE_CASE
  if (typeof errorCode === 'string') {
    errorCode = errorCode.toUpperCase().replace(/\s+/g, '_');
  }

  // 4. In development mode, provide extra debugging assistance for unexpected errors
  if (config.nodeEnv === 'development' && !isTrusted) {
    message = err.message || message;
    if (err.code && typeof err.code === 'string') {
      errorCode = err.code.toUpperCase().replace(/\s+/g, '_');
    }
  }

  // 5. Build standardized error envelope
  const payload = {
    success: false,
    error: {
      code: errorCode,
      message,
    },
  };

  // 6. Preserve validation details ONLY from trusted application errors
  if (isTrusted && err.details) {
    payload.error.details = err.details;
  }

  // 7. Include stack trace ONLY in development
  if (config.nodeEnv === 'development' && err.stack) {
    payload.error.stack = err.stack;
  }

  return res.status(statusCode).json(payload);
};
