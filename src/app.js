import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'path';
import pool from './config/database.js';
import config from './config/environment.js';
import healthRoutes from './routes/health.routes.js';
import adminAuthRoutes from './routes/admin.auth.routes.js';
import roleRoutes from './routes/role.routes.js';
import categoryRoutes from './routes/category.routes.js';
import userAuthRoutes from './routes/auth.routes.js';
import adminUserRoutes from './routes/user.routes.js';
import adminPostRoutes from './routes/adminPost.routes.js';
import supportTicketRoutes from './routes/supportTicket.routes.js';
import { errorHandler } from './middleware/errorHandler.js';
import { AppError } from './utils/AppError.js';
import profileRoutes from './routes/profile.route.js';
import listingRoutes from './routes/listing.routes.js';
import conversationRoutes from './routes/conversation.routes.js';
import blockRoutes from './routes/block.routes.js';
import reviewRoutes from './routes/review.routes.js';
import publicUserRoutes from './routes/userPublic.routes.js';
import { generalApiLimiter } from './middleware/rateLimiter.js';
import { paginationMiddleware } from './middleware/pagination.middleware.js';

const app = express();

// Needed if behind a reverse proxy (Nginx, Cloudflare, ngrok, etc.) so req.ip is accurate
app.set('trust proxy', 1);

app.use(
    helmet({
        crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
);

app.use(
    cors({
        origin: config.adminPanelUrl,
    })
);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(paginationMiddleware());

app.use('/api', healthRoutes);

// Apply general rate limit before v1 routes
app.use('/api/v1', generalApiLimiter);

const v1Router = express.Router();

v1Router.use('/admin/auth', adminAuthRoutes);
v1Router.use('/admin', adminAuthRoutes);
v1Router.use('/admins', adminAuthRoutes);

v1Router.use('/roles', roleRoutes);

v1Router.use('/categories', categoryRoutes);

v1Router.use('/admin/users', adminUserRoutes);
v1Router.use('/admin/posts', adminPostRoutes);
v1Router.use('/admin/support-tickets', supportTicketRoutes);

app.use('/api/v1/auth', userAuthRoutes({ pool, config }));

app.use('/api/v1/me', profileRoutes({ pool, config }));

app.use('/api/v1/listings', listingRoutes({ pool, config }));

// Mobile messaging, deals, reviews, blocks & public profile
app.use('/api/v1/conversations', conversationRoutes({ pool, config }));
app.use('/api/v1/blocks', blockRoutes({ pool, config }));
app.use('/api/v1/reviews', reviewRoutes({ pool, config }));
app.use('/api/v1/users', publicUserRoutes({ pool, config }));

app.use('/api/v1', v1Router);

// for uploading image
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

app.use((req, res, next) => {
    next(new AppError(404, 'NOT_FOUND', `Cannot ${req.method} ${req.originalUrl}`));
});

app.use(errorHandler);

export default app;