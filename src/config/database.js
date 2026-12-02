import mysql from 'mysql2/promise';
import config from './environment.js';

/**
 * MySQL Connection Pool
 * Manages reusable database connections using native async/await promises
 */

const pool = mysql.createPool({
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.name,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0,
  timezone: '+05:30',
});

pool.on('connection', (connection) => {
  connection.query("SET time_zone = '+05:30'");
});

/**
 * Pings database to test connection
 */
export const testConnection = async () => {
  const connection = await pool.getConnection();
  try {
    await connection.ping();
  } finally {
    connection.release();
  }
};

export default pool;
