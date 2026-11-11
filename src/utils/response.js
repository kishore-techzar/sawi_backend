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
