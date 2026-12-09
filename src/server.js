import app from './app.js';
import config from './config/environment.js';
import pool from './config/database.js';
import { runMigrations } from './db/migrations/migrate.js';
import { seedAdminRBAC } from './db/seeds/adminSeeder.js';
import { startLoginHistoryCleanupJob } from './services/loginHistoryCleanup.service.js';

async function startServer() {
    try {
        // Run database migrations & seed initial RBAC data
        console.log('🔄 Checking database migrations...');
        await runMigrations();
        await seedAdminRBAC();
        startLoginHistoryCleanupJob();

        // Start Express HTTP Server
        const server = app.listen(config.port, () => {
            console.log('===============================================');
            console.log(` SAWI UAE Marketplace - Backend API Service`);
            console.log(` Environment  : ${config.nodeEnv}`);
            console.log(` Server Port  : ${config.port}`);
            console.log(` Database     : Connected (${config.db.name})`);
            console.log(` Health Check : http://localhost:${config.port}/api/health`);
            console.log('===============================================');
        });

        // Graceful Shutdown Handlers
        const shutdown = (signal) => {
            console.log(`\n${signal} signal received: closing server...`);
            server.close(async () => {
                try {
                    await pool.end();
                    console.log('MySQL connection pool closed.');
                } catch (err) {
                    console.error('Error closing MySQL pool:', err.message);
                }
                console.log('HTTP server closed.');
                process.exit(0);
            });
        };

        process.on('SIGTERM', () => shutdown('SIGTERM'));
        process.on('SIGINT', () => shutdown('SIGINT'));

    } catch (error) {
        console.error('❌ Failed to start server:', error.message);
        console.error(`👉 Ensure MySQL server is running on ${config.db.host}:${config.db.port}`);
        console.error(`👉 Verify credentials in sawi_backend/.env`);
        process.exit(1);
    }
}

startServer();
