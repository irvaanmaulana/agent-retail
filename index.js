'use strict';
require('./src/config/env');

const logger = require('./src/utils/logger');
const { getPool, closePool } = require('./src/config/db');
const { createWhatsAppClient } = require('./src/services/whatsappService');

async function bootstrap() {
    logger.info('=== WhatsApp Retail Fashion Bot Starting ===');

    try { await getPool(); logger.info('[Bootstrap] Database OK ✓'); }
    catch { logger.fatal('[Bootstrap] DB connection failed. Exit.'); process.exit(1); }

    const client = createWhatsAppClient();
    await client.initialize();

    const shutdown = async sig => {
        logger.info('[Shutdown] ' + sig + ' — closing...');
        await client.destroy();
        await closePool();
        process.exit(0);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('uncaughtException', err => { logger.fatal({ err }, 'Uncaught Exception'); process.exit(1); });
    process.on('unhandledRejection', reason => { logger.error({ reason }, 'Unhandled Rejection'); });
}

bootstrap();