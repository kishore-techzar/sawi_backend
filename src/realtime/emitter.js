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

/**
 * Immediately disconnect every socket belonging to a user (all devices).
 * Used when an admin suspends an account so an already-connected socket cannot
 * keep sending messages/events.
 */
export const disconnectUser = (userId) => {
    if (!ioInstance) return 0;
    const id = Number(userId);
    if (!id) return 0;
    const room = ioInstance.sockets.adapter.rooms.get(`user:${id}`);
    const count = room ? room.size : 0;
    ioInstance.in(`user:${id}`).disconnectSockets(true);
    return count;
};
