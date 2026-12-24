import jwt from 'jsonwebtoken';
import config from '../config/environment.js';
import { AuthModel } from '../models/auth.model.js';
import { AppError } from '../utils/AppError.js';
import { findAdminById } from '../models/admin.model.js';

export const authenticateAdmin = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            throw new AppError(401, 'UNAUTHORIZED', 'Access token is required. Format: Bearer <token>');
        }

        const token = authHeader.split(' ')[1]?.trim();
        if (!token) {
            throw new AppError(401, 'UNAUTHORIZED', 'Access token is missing');
        }

        let decoded;
        try {
            decoded = jwt.verify(token, config.jwt.accessSecret);
        } catch (err) {
            if (err.name === 'TokenExpiredError') {
                throw new AppError(401, 'TOKEN_EXPIRED', 'Token has expired, please log in again');
            }
            throw new AppError(401, 'INVALID_TOKEN', 'Invalid authentication token');
        }

        if (!decoded || !decoded.id) {
            throw new AppError(401, 'INVALID_TOKEN', 'Malformed authentication token payload');
        }

        const sessionStartedAt = decoded.sessionStart || (decoded.iat ? decoded.iat * 1000 : Date.now());
        const absoluteSessionMs = config.jwt.adminAbsoluteSessionHours * 60 * 60 * 1000;
        if (Date.now() - sessionStartedAt >= absoluteSessionMs) {
            throw new AppError(401, 'SESSION_EXPIRED', 'Your session has expired, please log in again');
        }

        const admin = await findAdminById(decoded.id);
        if (!admin) {
            throw new AppError(401, 'UNAUTHORIZED', 'Admin account associated with this token no longer exists');
        }

        if (!admin.is_active) {
            throw new AppError(403, 'ACCOUNT_INACTIVE', 'Your admin account has been deactivated');
        }

        req.admin = admin;
        req.adminToken = decoded;
        next();
    } catch (error) {
        next(error);
    }
};

export const optionalAuthenticateAdmin = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return next();
        }

        const token = authHeader.split(' ')[1]?.trim();
        if (!token) {
            return next();
        }

        try {
            const decoded = jwt.verify(token, config.jwt.accessSecret);
            if (decoded && decoded.id) {
                const admin = await findAdminById(decoded.id);
                if (admin && admin.is_active) {
                    req.admin = admin;
                }
            }
        } catch (error) {
            console.log(error);
        }

        next();
    } catch (error) {
        next(error);
    }
};

export const authenticateUser = ({ pool, config }) => async (req, _res, next) => {
    try {
        const header = req.headers.authorization || '';
        const [scheme, token] = header.split(' ');

        if (scheme !== 'Bearer' || !token) {
            throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
        }

        const payload = jwt.verify(token, config.jwt.accessSecret, {
            issuer: 'sawi-api',
            audience: 'sawi-mobile'
        });

        if (payload.type !== 'user') {
            throw new AppError(401, 'INVALID_TOKEN', 'Invalid access token');
        }

        const user = await new AuthModel(pool).findById(payload.sub);
        if (!user || user.status !== 'active') {
            throw new AppError(403, 'ACCOUNT_UNAVAILABLE', 'Account is suspended or unavailable');
        }

        const tokenVersion = payload.token_version ?? 1;
        const currentVersion = user.token_version ?? 1;
        if (tokenVersion !== currentVersion) {
            throw new AppError(401, 'TOKEN_REVOKED', 'Session has been invalidated. Please log in again.');
        }

        req.user = user;
        next();
    } catch (err) {
        next(err instanceof AppError ? err : new AppError(401, 'INVALID_TOKEN', 'Invalid or expired access token'));
    }
};