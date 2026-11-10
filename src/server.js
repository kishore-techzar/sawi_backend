import app from './app.js';
import config from './config/environment.js';
import pool from './config/database.js'; // 👈 1. Pool import panrom

// 2. Server start aagum podhe DB check panrom
async function startServer() {
  try {
    // MySQL ping test
    await pool.query('SELECT 1');

    const server = app.listen(config.port, () => {
      console.log('===============================================');
      console.log(` SAWI UAE Marketplace - Backend API Service`);
      console.log(` Environment : ${config.nodeEnv}`);
      console.log(` Server Port : ${config.port}`);
      console.log(` Database    : Connected successfully (${config.db.name})`); // 👈 3. Inga print aagum!
      console.log(` Health Check: http://localhost:${config.port}/api/health`);
      console.log('===============================================');
    });

    // Graceful shutdown
    process.on('SIGTERM', () => {
      console.log('SIGTERM signal received: closing HTTP server');
      server.close(() => console.log('HTTP server closed'));
    });

    process.on('SIGINT', () => {
      console.log('\nGracefully shutting down...');
      server.close(() => {
        console.log('HTTP server closed');
        process.exit(0);
      });
    });

  } catch (error) {
    console.error('❌ Failed to connect to MySQL database:', error.message);
    process.exit(1); // Database illana server start aagaadhu, stop aayidum!
  }
}

startServer();