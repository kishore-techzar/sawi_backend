import dotenv from 'dotenv';
dotenv.config();


// Mandatory security check: Fail fast if secrets are missing
if (!process.env.JWT_ACCESS_SECRET) {
    throw new Error('FATAL: JWT_ACCESS_SECRET is strictly required in .env');
}
if (!process.env.SUPER_ADMIN_PASSWORD) {
    throw new Error('FATAL: SUPER_ADMIN_PASSWORD is strictly required in .env');
}

const config = {
    port: process.env.PORT || 5000,
    nodeEnv: process.env.NODE_ENV || 'production',
    devTestIp: process.env.DEV_TEST_IP || '',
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
        password: process.env.SUPER_ADMIN_PASSWORD,
    },
    jwt: {
        accessSecret: process.env.JWT_ACCESS_SECRET,
        accessExpiresIn: process.env.JWT_EXPIRES_IN || '15m',
        refreshExpiresDays: Number(process.env.REFRESH_TOKEN_EXPIRES_DAYS) || 30,
    },
};

export default config;
