import express from 'express';
import cors from 'cors';
import path from 'path';
import pool from './config/database.js';
import config from './config/environment.js';
import healthRoutes from './routes/health.routes.js';
import adminAuthRoutes from './routes/admin.auth.routes.js';
import roleRoutes from './routes/role.routes.js';
import categoryRoutes from './routes/category.routes.js';
import userAuthRoutes from './routes/auth.routes.js';
import adminUserRoutes from './routes/user.routes.js';
import { errorHandler } from './middleware/errorHandler.js';
import { AppError } from './utils/AppError.js';
import profileRoutes from './routes/profile.route.js';

const app = express();

app.use(
    cors({
        origin: config.adminPanelUrl,
    })
);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

app.use('/api', healthRoutes);

const v1Router = express.Router();

v1Router.use('/admin/auth', adminAuthRoutes);
v1Router.use('/admin', adminAuthRoutes);
v1Router.use('/admins', adminAuthRoutes);

v1Router.use('/roles', roleRoutes);

v1Router.use('/categories', categoryRoutes);

v1Router.use('/admin/users', adminUserRoutes);

app.use('/api/v1/auth', userAuthRoutes({ pool, config }));

app.use('/api/v1/me',profileRoutes({pool,config}));

app.use('/api/v1', v1Router);

// for uploading image
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

app.use((req, res, next) => {
    next(new AppError(404, 'NOT_FOUND', `Cannot ${req.method} ${req.originalUrl}`));
});

app.use(errorHandler);

export default app;
