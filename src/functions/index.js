'use strict';
/**
 * Dynamic Function Registry untuk Gemini Function Calling.
 * Tambah fitur baru:
 * 1. Buat file di src/functions/ dengan export { definition, handler }
 * 2. Import di sini
 * 3. Masukkan ke array modules
 * 4. Restart → langsung aktif
 */

const checkStock = require('./checkStock');
const checkPrice = require('./checkPrice');
const checkOrderStatus = require('./checkOrderStatus');
const checkSales = require('./checkSales');
const checkMaster = require('./checkMaster');
const checkArticle = require('./checkArticle');
const checkStockSummary = require('./checkStockSummary');
const checkTarget = require('./checkTarget');
const checkLastSold = {
    definition: checkSales.lastSoldDefinition,
    handler: checkSales.lastSoldHandler,
};

const modules = [
    checkStock,
    checkPrice,
    checkOrderStatus,
    checkSales,
    checkLastSold,
    checkMaster,
    checkArticle,
    checkStockSummary,
    checkTarget,
];

const functionDeclarations = modules.map(m => m.definition);
const functionHandlers = Object.fromEntries(modules.map(m => [m.definition.name, m.handler]));

module.exports = { functionDeclarations, functionHandlers };