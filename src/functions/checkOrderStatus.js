'use strict';
const { getOrderStatus } = require('../repository/orderRepository');

const definition = {
    name: 'check_order_status',
    description: 'Cek status Sales Order pelanggan berdasarkan nama atau kode customer.',
    parameters: {
        type: 'object',
        properties: { customer: { type: 'string', description: 'Nama atau kode customer' } },
        required: ['customer'],
    },
};

async function handler({ customer }) {
    const rows = await getOrderStatus(customer);
    if (!rows.length) return 'Tidak ditemukan order untuk "' + customer + '".';
    return 'Order "' + customer + '" (20 terbaru):\n' + rows.map(r =>
        '• SO#' + r.docNum + ' | ' + new Date(r.docDate).toLocaleDateString('id-ID') +
        ' | ' + r.currency + ' ' + Number(r.totalAmount).toLocaleString('id-ID') + ' | ' + r.status
    ).join('\n');
}

module.exports = { definition, handler };