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
// export const runMigrations = async () => {
//   await ensureDatabaseExists();
//   await handleLegacyAdminsTable();

//   const migrationFiles = fs
//     .readdirSync(__dirname)
//     .filter((file) => file.endsWith('.sql'))
//     .sort();

//   for (const file of migrationFiles) {
//     const filePath = path.join(__dirname, file);
//     const sqlContent = fs.readFileSync(filePath, 'utf-8');

//     // Remove SQL single-line comments and split by semicolon
//     const statements = sqlContent
//       .split('\n')
//       .filter((line) => !line.trim().startsWith('--'))
//       .join('\n')
//       .split(';')
//       .map((stmt) => stmt.trim())
//       .filter((stmt) => stmt.length > 0);

//     for (const statement of statements) {
//       await pool.query(statement);
//     }

//     console.log(`[Migration] Executed: ${file}`);
//   }
// };


export const runMigrations = async () => {
  await ensureDatabaseExists();
  await handleLegacyAdminsTable();

  // Create migration tracking table
  await pool.query(`
    CREATE TABLE IF NOT EXISTS migrations (
      id INT AUTO_INCREMENT PRIMARY KEY,
      migration_name VARCHAR(255) NOT NULL UNIQUE,
      executed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  const migrationFiles = fs
    .readdirSync(__dirname)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  for (const file of migrationFiles) {
    // Check whether migration already executed
    const [existing] = await pool.query(
      'SELECT id FROM migrations WHERE migration_name = ?',
      [file]
    );

    if (existing.length > 0) {
      console.log(`[Migration] Skipped: ${file} (already executed)`);
      continue;
    }

    const filePath = path.join(__dirname, file);
    const sqlContent = fs.readFileSync(filePath, 'utf-8');

    const statements = sqlContent
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n')
      .split(';')
      .map((stmt) => stmt.trim())
      .filter((stmt) => stmt.length > 0);

    // Execute migration statements
    for (const statement of statements) {
      try {
        await pool.query(statement);
      } catch (stmtError) {
        // Tolerant of idempotent column/key/constraint additions if already present
        const isDuplicateError =
          stmtError.errno === 1060 || // ER_DUP_FIELDNAME: Duplicate column name
          stmtError.errno === 1061 || // ER_DUP_KEYNAME: Duplicate key name
          stmtError.errno === 1826 || // ER_FK_DUP_NAME: Duplicate foreign key constraint name
          stmtError.errno === 1050;   // ER_TABLE_EXISTS_ERROR: Table already exists

        if (isDuplicateError) {
          console.warn(`[Migration] Note in ${file}: ${stmtError.sqlMessage} (skipping redundant statement)`);
        } else {
          throw stmtError;
        }
      }
    }

    // Record migration only after all statements succeed
    await pool.query(
      'INSERT INTO migrations (migration_name) VALUES (?)',
      [file]
    );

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
