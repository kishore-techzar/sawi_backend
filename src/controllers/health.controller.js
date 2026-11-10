import { sendSuccess } from '../utils/response.js';
import pool from '../config/database.js';

/**
 * Health check controller
 * Confirms API service and database connectivity
 */
export const getHealth = async (req, res, next) => {
  try {
    // Ping the database to verify active connection
    await pool.query('SELECT 1');

    const healthData = {
      timestamp: new Date().toISOString(),
      uptime: `${Math.floor(process.uptime())}s`,
      database: 'connected',
    };

    return sendSuccess(res, healthData, 'SAWI Backend API is healthy', 200);
  } catch (error) {
    // If DB fails, pass error to our centralized errorHandler
    next(error);
  }
};