'use strict';
require('dotenv').config();

const required = ['GEMINI_API_KEY', 'DB_SERVER', 'DB_DATABASE', 'DB_USER', 'DB_PASSWORD'];
for (const key of required) {
    if (!process.env[key]) throw new Error('[ENV] Missing: ' + key);
}

module.exports = {
    gemini: {
        apiKey: process.env.GEMINI_API_KEY,
        model: process.env.GEMINI_MODEL || 'gemini-1.5-flash',
    },
    google: {
        sheetId: process.env.GOOGLE_SHEET_ID,
        serviceAccountEmail: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
        privateKey: process.env.GOOGLE_PRIVATE_KEY ? process.env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, '\n') : undefined,
    },
    db: {
        server: process.env.DB_SERVER,
        port: parseInt(process.env.DB_PORT || '1433', 10),
        database: process.env.DB_DATABASE,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        encrypt: process.env.DB_ENCRYPT === 'true',
        trustServerCert: process.env.DB_TRUST_SERVER_CERT !== 'false',
        connectionTimeout: parseInt(process.env.DB_CONNECTION_TIMEOUT || '30000', 10),
        requestTimeout: parseInt(process.env.DB_REQUEST_TIMEOUT || '15000', 10),
        pool: {
            max: parseInt(process.env.DB_POOL_MAX || '10', 10),
            min: parseInt(process.env.DB_POOL_MIN || '2', 10),
            idleTimeoutMillis: parseInt(process.env.DB_POOL_IDLE_TIMEOUT || '30000', 10),
        },
    },
    app: {
        env: process.env.NODE_ENV || 'development',
        logLevel: process.env.LOG_LEVEL || 'info',
    },
};