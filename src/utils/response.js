// Standard Response handler

/**
 * Standard Success Response Helper
 * Keeps all successful API responses consistent across Mobile & Admin APIs
 *
 * @param {Object} res - Express response object
 * @param {*} data - Payload to return to client
 * @param {string} message - Human-readable success message
 * @param {number} statusCode - HTTP status code (default 200)
 * @param {Object|null} meta - Optional pagination/metadata object
 */
export const sendSuccess = (res, data = null, message = 'Success', statusCode = 200, meta = null) => {
  const payload = {
    success: true,
    data,
    message,
  };

  if (meta !== null && meta !== undefined) {
    payload.meta = meta;
  }

  return res.status(statusCode).json(payload);
};
