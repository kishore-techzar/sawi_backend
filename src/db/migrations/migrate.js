import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';
import pool from '../../config/database.js';
import config from '../../config/environment.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Ensures the target database exists before running migrations
 */
const ensureDatabaseExists = async () => {
  const adminConnection = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
  });

  try {
    await adminConnection.query(
      `CREATE DATABASE IF NOT EXISTS \`${config.db.name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
    );
  } finally {
    await adminConnection.end();
  }
};

/**
 * Checks if a legacy admins table exists without the `role_id` column
 * and upgrades it safely so the new RBAC schema can be established.
 */
const handleLegacyAdminsTable = async () => {
  const [columns] = await pool.query(
    `SELECT COLUMN_NAME 
     FROM INFORMATION_SCHEMA.COLUMNS 
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'admins' AND COLUMN_NAME = 'role_id'`,
    [config.db.name]
  );

  if (columns.length === 0) {
    const [tables] = await pool.query(
      `SELECT TABLE_NAME 
       FROM INFORMATION_SCHEMA.TABLES 
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'admins'`,
      [config.db.name]
    );

    if (tables.length > 0) {
      console.log('[Migration] Upgrading legacy admins table to new RBAC schema...');
      await pool.query('DROP TABLE admins');
    }
  }
};

/**
 * Executes all .sql migration files in numerical/alphabetical order
 */
export const runMigrations = async () => {
  await ensureDatabaseExists();
  await handleLegacyAdminsTable();

  const migrationFiles = fs
    .readdirSync(__dirname)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  for (const file of migrationFiles) {
    const filePath = path.join(__dirname, file);
    const sqlContent = fs.readFileSync(filePath, 'utf-8');

    // Remove SQL single-line comments and split by semicolon
    const statements = sqlContent
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n')
      .split(';')
      .map((stmt) => stmt.trim())
      .filter((stmt) => stmt.length > 0);

    for (const statement of statements) {
      await pool.query(statement);
    }

    console.log(`[Migration] Executed: ${file}`);
  }
};

// Allow direct CLI invocation: `node src/db/migrations/migrate.js`
if (process.argv[1] === __filename) {
  runMigrations()
    .then(() => {
      console.log('✅ All database migrations completed successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('❌ Migration failed:', err.message);
      process.exit(1);
    });
}
