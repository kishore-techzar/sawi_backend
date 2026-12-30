import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { AuthModel } from '../models/auth.model.js';
import { AppError } from '../utils/AppError.js';
import {
    setUserLastActiveNowModel,
    getConversationPartnerIdsModel,
    touchUserActivityModel,
} from '../models/message.model.js';
import { messageService } from '../services/message.service.js';
import { setSocketIO, emitToUser } from './emitter.js';

const extractToken = (socket) => {
    const authToken = socket.handshake.auth?.token;
    const queryToken = socket.handshake.query?.token;
    const header = socket.handshake.headers?.authorization || '';
    const bearer = header.startsWith('Bearer ') ? header.slice(7) : null;
    const raw = authToken || queryToken || bearer || '';
    return String(raw).replace(/^Bearer\s+/i, '').trim();
};

const socketError = (err) => {
    if (err instanceof AppError) {
        return {
            code: err.code || 'BAD_REQUEST',
            message: err.message || 'Request failed',
        };
    }
    if (err?.name === 'TokenExpiredError') {
        return { code: 'TOKEN_EXPIRED', message: 'Token has expired' };
    }
    if (err?.name === 'JsonWebTokenError') {
        return { code: 'INVALID_TOKEN', message: 'Invalid authentication token' };
    }
    return { code: 'INTERNAL_SERVER_ERROR', message: 'Internal server error' };
};

export const initSocketServer = (httpServer, { pool, config }) => {
    const io = new Server(httpServer, {
        cors: {
            origin: config.adminPanelUrl,
            methods: ['GET', 'POST'],
        },
        pingInterval: 25000,
        pingTimeout: 20000,
    });

    setSocketIO(io);

    const onlineSockets = new Map();

    const broadcastPresence = async (userId, isActiveNow, lastActiveAt) => {
        try {
            const partnerIds = await getConversationPartnerIdsModel(userId);
            const payload = {
                user_id: Number(userId),
                is_active_now: Boolean(isActiveNow),
                last_active_at: lastActiveAt || null,
            };
            for (const partnerId of partnerIds) {
                emitToUser(partnerId, 'presence:update', payload);
            }
        } catch (err) {
            console.error('[Socket] Failed to broadcast presence:', err.message);
        }
    };

    // Authenticate socket handshake using the same mobile JWT access token
    io.use(async (socket, next) => {
        try {
            const token = extractToken(socket);
            if (!token) {
                const err = new Error('UNAUTHORIZED');
                err.data = { code: 'UNAUTHORIZED', message: 'Authentication token is required' };
                return next(err);
            }

            let payload;
            try {
                payload = jwt.verify(token, config.jwt.accessSecret, {
                    issuer: 'sawi-api',
                    audience: 'sawi-mobile',
                });
            } catch (verifyErr) {
                const err = new Error('UNAUTHORIZED');
                err.data =
                    verifyErr?.name === 'TokenExpiredError'
                        ? { code: 'TOKEN_EXPIRED', message: 'Token has expired, please log in again' }
                        : { code: 'INVALID_TOKEN', message: 'Invalid authentication token' };
                return next(err);
            }

            if (payload.type !== 'user') {
                const err = new Error('UNAUTHORIZED');
                err.data = { code: 'INVALID_TOKEN', message: 'Invalid access token' };
                return next(err);
            }

            const user = await new AuthModel(pool).findById(payload.sub);
            if (!user || user.status !== 'active') {
                const err = new Error('FORBIDDEN');
                err.data = {
                    code: 'ACCOUNT_UNAVAILABLE',
                    message: 'Account is suspended or unavailable',
                };
                return next(err);
            }

            const tokenVersion = payload.token_version ?? 1;
            if (tokenVersion !== (user.token_version ?? 1)) {
                const err = new Error('UNAUTHORIZED');
                err.data = {
                    code: 'TOKEN_REVOKED',
                    message: 'Session has been invalidated. Please log in again.',
                };
                return next(err);
            }

            socket.user = user;
            socket.userId = Number(user.id);
            next();
        } catch (err) {
            console.error('[Socket] Auth error:', err.message);
            const e = new Error('UNAUTHORIZED');
            e.data = { code: 'UNAUTHORIZED', message: 'Authentication failed' };
            next(e);
        }
    });

    io.on('connection', async (socket) => {
        const userId = socket.userId;

        // Personal room receives conversation/message/deal events on all of this user's devices
        await socket.join(`user:${userId}`);

        let sockets = onlineSockets.get(userId);
        const isFirstConnection = !sockets;
        if (!sockets) {
            sockets = new Set();
            onlineSockets.set(userId, sockets);
        }
        sockets.add(socket.id);

        if (isFirstConnection) {
            try {
                const lastActiveAt = await setUserLastActiveNowModel(userId);
                await broadcastPresence(userId, true, lastActiveAt);
            } catch (err) {
                console.error('[Socket] Failed to update presence on connect:', err.message);
            }
        }

        socket.emit('session:ready', {
            user_id: userId,
            connected_at: new Date().toISOString(),
        });

        const reply = (ack, payload) => {
            if (typeof ack === 'function') ack(payload);
        };

        const fail = (ack, err) => {
            const error = socketError(err);
            reply(ack, { success: false, error });
            if (typeof ack !== 'function') {
                socket.emit('socket:error', { success: false, error });
            }
        };

        const parseConversationId = (payload = {}) => {
            const id = Number(payload.conversation_id);
            if (!Number.isInteger(id) || id <= 0) {
                throw new AppError(
                    400,
                    'VALIDATION_ERROR',
                    'conversation_id must be a positive integer'
                );
            }
            return id;
        };

        // Join a conversation room (optional; all events are also delivered via the user room)
        socket.on('conversation:join', async (payload = {}, ack) => {
            try {
                const conversationId = parseConversationId(payload);
                await messageService.assertConversationAccess(conversationId, userId);
                await socket.join(`conversation:${conversationId}`);
                reply(ack, { success: true, data: { conversation_id: conversationId } });
            } catch (err) {
                fail(ack, err);
            }
        });

        socket.on('conversation:leave', async (payload = {}, ack) => {
            try {
                const conversationId = parseConversationId(payload);
                await socket.leave(`conversation:${conversationId}`);
                reply(ack, { success: true, data: { conversation_id: conversationId } });
            } catch (err) {
                fail(ack, err);
            }
        });

        // Send a text message in real time.
        // Image URLs are NOT accepted here; images must go through the upload API
        // (POST /conversations/:id/messages/image) so they cannot be spoofed.
        socket.on('message:send', async (payload = {}, ack) => {
            try {
                const conversationId = parseConversationId(payload);
                const message = await messageService.sendMessage(userId, conversationId, {
                    text: payload.text ?? payload.message ?? payload.body,
                });
                reply(ack, {
                    success: true,
                    data: message,
                    temp_id: payload.temp_id ?? null,
                });
            } catch (err) {
                fail(ack, err);
            }
        });

        // Mark conversation as read
        socket.on('message:read', async (payload = {}, ack) => {
            try {
                const conversationId = parseConversationId(payload);
                const data = await messageService.markRead(userId, conversationId);
                reply(ack, { success: true, data });
            } catch (err) {
                fail(ack, err);
            }
        });

        // Typing indicators (forwarded only to the other participant)
        const handleTyping = (event) => async (payload = {}, ack) => {
            try {
                const conversationId = parseConversationId(payload);
                const access = await messageService.assertConversationAccess(conversationId, userId);
                emitToUser(access.otherUserId, event, {
                    conversation_id: conversationId,
                    user_id: userId,
                });
                reply(ack, { success: true, data: { conversation_id: conversationId } });
            } catch (err) {
                fail(ack, err);
            }
        };

        socket.on('typing:start', handleTyping('typing:start'));
        socket.on('typing:stop', handleTyping('typing:stop'));

        // Lightweight keep-alive for presence
        socket.on('presence:ping', async (_payload, ack) => {
            try {
                await touchUserActivityModel(userId);
                reply(ack, { success: true, data: { user_id: userId } });
            } catch (err) {
                fail(ack, err);
            }
        });

        socket.on('disconnect', async () => {
            const userSockets = onlineSockets.get(userId);
            if (!userSockets) return;

            userSockets.delete(socket.id);
            if (userSockets.size === 0) {
                onlineSockets.delete(userId);
                try {
                    const lastActiveAt = await setUserLastActiveNowModel(userId);
                    await broadcastPresence(userId, false, lastActiveAt);
                } catch (err) {
                    console.error('[Socket] Failed to update presence on disconnect:', err.message);
                }
            }
        });
    });

    io.engine.on('connection_error', (err) => {
        console.warn('[Socket] Connection error:', err.code, err.message);
    });

    return io;
};
