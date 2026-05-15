'use strict';
const { getStockByItem } = require('../repository/stockRepository');

const definition = {
    name: 'check_stock',
    description: 'Cek stok produk fashion berdasarkan nama atau kode item.',
    parameters: {
        type: 'object',
        properties: { item: { type: 'string', description: 'Nama atau item code, contoh: "kemeja batik"' } },
        required: ['item'],
    },
};

async function handler({ item }) {
    const rows = await getStockByItem(item);
    if (!rows.length) return 'Maaf, stok untuk "' + item + '" tidak ditemukan.';
    return 'Stok "' + item + '":\n' + rows.map(r =>
        '• [' + r.itemCode + '] ' + r.itemName + ' | Gudang: ' + r.warehouse + ' | Tersedia: ' + r.available
    ).join('\n');
}

module.exports = { definition, handler };