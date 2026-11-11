import dotenv from 'dotenv';
dotenv.config();

const config = {
    port: process.env.PORT || 5000,
    nodeEnv: process.env.NODE_ENV || 'production',
    adminPanelUrl: process.env.ADMIN_PANEL_URL || 'http://localhost:5173',
    db: {
        host: process.env.DB_HOST || 'localhost',
        port: Number(process.env.DB_PORT) || 3306,
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || '',
        name: process.env.DB_NAME || 'sawi_db',
    },
    superAdmin: {
        name: process.env.SUPER_ADMIN_NAME || 'Super Admin',
        email: process.env.SUPER_ADMIN_EMAIL || 'admin@sawi.ae',
        password: process.env.SUPER_ADMIN_PASSWORD || 'Admin@SAWI2026!',
    },
    jwt: {
        accessSecret: process.env.JWT_ACCESS_SECRET || 'sawi_jwt_super_secret_fallback_key',
        expiresIn: process.env.JWT_EXPIRES_IN || '1d',
    },
};

export default config;
