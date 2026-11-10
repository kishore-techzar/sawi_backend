import express from 'express';
import cors from 'cors';
import config from './config/environment.js';
import healthRoutes from './routes/health.routes.js';
import { errorHandler } from './middleware/errorHandler.js';
import { AppError } from './utils/AppError.js';

const app = express();

// 1. CORS Middleware
app.use(
  cors({
    origin: config.adminPanelUrl,
  })
);

// 2. Body Parser Middlewares with 1mb limit
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// 3. System & Monitoring Routes
app.use('/api', healthRoutes);

// 4. API v1 Router Mount Point (Ready for business routes)
const v1Router = express.Router();
app.use('/api/v1', v1Router);

// 5. Fallback 404 Handler for Unknown Routes (Passes AppError to centralized errorHandler)
app.use((req, res, next) => {
  next(
    new AppError(
      404,
      'NOT_FOUND',
      `Cannot ${req.method} ${req.originalUrl}`
    )
  );
});

// 6. Global Centralized Error Handler (MUST BE LAST)
app.use(errorHandler);

export default app;
