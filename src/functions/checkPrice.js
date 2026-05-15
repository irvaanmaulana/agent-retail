'use strict';
const { getPriceByItem } = require('../repository/priceRepository');

const definition = {
    name: 'check_price',
    description: 'Cek harga produk fashion dari price list SAP B1.',
    parameters: {
        type: 'object',
        properties: { item: { type: 'string', description: 'Nama atau item code, contoh: "celana jeans"' } },
        required: ['item'],
    },
};

async function handler({ item }) {
    const rows = await getPriceByItem(item);
    if (!rows.length) return 'Harga untuk "' + item + '" tidak ditemukan.';
    return 'Harga "' + item + '":\n' + rows.map(r =>
        '• [' + r.itemCode + '] ' + r.itemName + ' | ' + r.currency + ' ' + Number(r.price).toLocaleString("id-ID")
    ).join('\n');
}

module.exports = { definition, handler };