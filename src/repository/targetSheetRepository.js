'use strict';
const { GoogleSpreadsheet } = require('google-spreadsheet');
const { JWT } = require('google-auth-library');
const env = require('../config/env');
const logger = require('../config/logger');

let doc = null;

async function getSheetDoc() {
    if (doc) return doc;
    if (!env.google.serviceAccountEmail || !env.google.privateKey || !env.google.sheetId) {
        throw new Error('Google Sheets credentials not configured.');
    }
    const serviceAccountAuth = new JWT({
        email: env.google.serviceAccountEmail,
        key: env.google.privateKey,
        scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
    });
    doc = new GoogleSpreadsheet(env.google.sheetId, serviceAccountAuth);
    await doc.loadInfo();
    return doc;
}

async function getTargetData(entityName) {
    try {
        const doc = await getSheetDoc();
        const sheet = doc.sheetsByIndex[0]; // Assume first sheet
        const rows = await sheet.getRows();

        // Columns expected: SPV, Toko, Target, Actual, Pencapaian
        // If entityName is provided, filter by SPV or Toko
        let filtered = rows;
        if (entityName) {
            const lowerEntity = entityName.toLowerCase();
            filtered = rows.filter(r => {
                const spv = (r.get('SPV') || '').toLowerCase();
                const toko = (r.get('Toko') || '').toLowerCase();
                return spv.includes(lowerEntity) || toko.includes(lowerEntity);
            });
        }
        
        return filtered.map(r => ({
            spv: r.get('SPV'),
            toko: r.get('Toko'),
            target: r.get('Target'),
            actual: r.get('Actual'),
            pencapaian: r.get('Pencapaian')
        }));
    } catch (error) {
        logger.error('Error fetching target data from sheet: ' + error.message);
        throw error;
    }
}

module.exports = { getTargetData };
