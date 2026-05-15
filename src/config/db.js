'use strict';
const sql = require('mssql');
const config = require('./env');
const logger = require('../utils/logger');

let _pool = null;

async function getPool() {
    if (_pool && _pool.connected) return _pool;
    try {
        logger.info('[DB] Connecting to SAP B1...');
        _pool = await sql.connect({
            server: config.db.server, port: config.db.port,
            database: config.db.database, user: config.db.user, password: config.db.password,
            options: {
                encrypt: config.db.encrypt,
                trustServerCertificate: config.db.trustServerCert,
                connectTimeout: config.db.connectionTimeout,
                requestTimeout: config.db.requestTimeout,
            },
            pool: config.db.pool,
        });
        _pool.on('error', err => { logger.error({ err }, '[DB] Pool error'); _pool = null; });
        logger.info('[DB] Pool established ✓');
        return _pool;
    } catch (err) {
        logger.fatal({ err }, '[DB] Connection failed');
        throw err;
    }
}

async function closePool() {
    if (_pool) { await _pool.close(); _pool = null; logger.info('[DB] Pool closed'); }
}

module.exports = { getPool, closePool, sql };