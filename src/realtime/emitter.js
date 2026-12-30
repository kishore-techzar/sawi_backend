let ioInstance = null;

export const setSocketIO = (io) => {
    ioInstance = io;
};

export const getSocketIO = () => ioInstance;

/**
 * Emit an event to every socket belonging to a user (supports multiple devices).
 */
export const emitToUser = (userId, event, payload) => {
    if (!ioInstance) return;
    const id = Number(userId);
    if (!id) return;
    ioInstance.to(`user:${id}`).emit(event, payload);
};

/**
 * Emit an event to a list of users (deduplicated).
 */
export const emitToUsers = (userIds, event, payload) => {
    if (!ioInstance) return;
    const uniqueIds = [...new Set((userIds || []).map(Number).filter(Boolean))];
    for (const id of uniqueIds) {
        ioInstance.to(`user:${id}`).emit(event, payload);
    }
};
