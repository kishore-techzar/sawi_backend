import express from 'express';
import cors from 'cors';
import config from './config/environment.js';
import healthRoutes from './routes/health.routes.js';
import adminAuthRoutes from './routes/admin.auth.routes.js';
import roleRoutes from './routes/role.routes.js';
import categoryRoutes from './routes/category.routes.js';
import { errorHandler } from './middleware/errorHandler.js';
import { AppError } from './utils/AppError.js';

const app = express();

// 1. CORS Configuration
app.use(
  cors({
    origin: config.adminPanelUrl,
    credentials: true,
  })
);

// 2. Body Parser Middlewares
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// 3. Health & System Routes
app.use('/api', healthRoutes);

// 4. API v1 Router Mount Point
const v1Router = express.Router();

// Admin Authentication & Account Routes
v1Router.use('/admin/auth', adminAuthRoutes);
v1Router.use('/admin', adminAuthRoutes);
v1Router.use('/admins', adminAuthRoutes);

// RBAC Role & Permission Routes
v1Router.use('/roles', roleRoutes);

// Marketplace Category & Subcategory Routes
v1Router.use('/categories', categoryRoutes);

app.use('/api/v1', v1Router);

// 5. 404 Route Catch-All
app.use((req, res, next) => {
  next(new AppError(404, 'NOT_FOUND', `Cannot ${req.method} ${req.originalUrl}`));
});

// 6. Centralized Error Handler
app.use(errorHandler);

export default app;
